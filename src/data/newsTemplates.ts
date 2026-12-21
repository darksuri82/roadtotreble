import type { CommunityBoardTag } from '../types/dynasty';

// v12.66: the particle helper lives in utils/josa (shared by news, epilogues and screens)
import { josa, josaOf } from '../utils/josa';

export { josa };

export const COMMUNITY_HANDLES = [
  'ㅇㅇ(223.38)',
  'ㅇㅇ(118.235)',
  'ㅇㅇ(59.14)',
  'ㅇㅇ(175.223)',
  'ㅇㅇ(211.36)',
  'ㅇㅇ(121.168)',
  '에펨코_해축러',
  '새벽3시직관',
  '축알못감별사',
  '전술판찢었다',
  '명장호소인감시단',
  '유망주코인풀매수',
  '트레블못하면삭발',
  '국밥전술단',
  '해축갤고인물',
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
  '시너지4선장인',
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
  nextWinRound: number;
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
  venue?: 'home' | 'away';
  goalDiff?: number;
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

/** 1. Big Win / Dominant Victory (6 distinct angles) */
export const BIG_WIN_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'bw-1',
    fits: wonBy(3),
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `솔직히 ${c.opp} ${josa(c.score, '으로/로')} 개박살낸 거 실화냐?? ${c.mom} 인간계 탈출함`,
    body: (c) =>
      `새벽에 안 자고 본 보람이 있네 ㄹㅇ. ${c.mom}(평점 ${c.momRating}) 공 잡을 때마다 ${c.opp} 수비수들 단체로 얼음 됨 ㅋㅋㅋ ${c.club} 경기력 요즘 유럽 원탑 아니냐`,
    comments: (c) => [
      { text: `ㅇㅈ ㅋㅋ 저게 축구지 무슨 예술을 하고 자빠졌네` },
      { text: `근데 ${josa(c.opp, '이/가')} 오늘 너무 못해서 거품 조금 낀 거 아님? 다음 빅매치 보고 판단함` },
      { text: `ㄴ 억까 어그로 컷 ㅅㄱ ㅋㅋㅋ 팩트는 지금 ${c.club} ${c.rank}위라는 거임`, isReply: true },
    ],
  },
  {
    id: 'bw-2',
    fits: wonBy(3),
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.opp} 팬들 오늘 밤 잠 못 자겠네 ㅋㅋㅋㅋ ${c.score} 학살극`,
    body: (c) =>
      `아니 같은 리그 팀 맞냐고 ㅋㅋㅋ ${c.formation} 전술에 ${c.opp} 애들 숨도 못 쉬고 두들겨 맞네. 후반에는 그냥 연습 경기하는 줄 알았다 진심`,
    comments: (c) => [
      { text: `${c.opp} 감독 표정 썩어가는 거 중계 잡힐 때마다 개웃겼음 ㅋㅋㅋㅋ` },
      { text: `${c.mom} 평점 ${c.momRating} 찍는 동안 상대 풀백 은퇴 고민했을 듯` },
      { text: `ㄴ 진심 공 뺏으려고 달려가는데 잔상만 남더라 ㄷㄷ`, isReply: true },
    ],
  },
  {
    id: 'bw-3',
    fits: wonBy(2),
    boardTag: '개념글',
    title: (c) => `[분석] ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${josa(c.score, '으로/로')} 찢어버린 진짜 이유 (전술판 찢음)`,
    body: (c) =>
      `그냥 선수빨로 이긴 게 아니라 ${c.tacticName} 빌드업 라인이 완벽하게 맞물림. 중원 압박 풀고 들어가는 속도가 미쳤고 ${c.mom} 마무리까지 교과서 그 자체였다`,
    comments: (c) => [
      { text: `장문 분석 개추 ㅋㅋ 요즘 ${c.club} 전술 완성도 ㄹㅇ 물올랐음` },
      { text: `이 정도면 챔스 우승 후보 1순위로 올려도 반박 불가 아니냐` },
      { text: `ㄴ 설레발 치면 다음 라운드에 귀신같이 미끄러짐 쉿 해라 제발 ㅠㅠ`, isReply: true },
    ],
  },
  {
    id: 'bw-4',
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.mom} 축구 보다가 소름 돋아서 치킨 식었다 ㅋㅋㅋ`,
    body: (c) =>
      `${c.score} 대승도 대승인데 ${c.mom}(${c.momRating}) 터치 하나하나가 그냥 탈압박 마스터임. 저 선수가 우리 팀 유니폼 입고 뛴다는 게 감사할 따름이다 ㄹㅇ`,
    comments: (c) => [
      { text: `치킨 값 안 아까운 경기 ㄹㅇ 오랜만에 봤네 ㅋㅋㅋㅋ` },
      { text: `상대 팀 팬인데 오늘 진짜 벽 느꼈다… ${c.club} 우승 인정한다` },
      { text: `ㄴ 훈훈한 척하지 마라 ㅋㅋ 다음 맞대결 때는 또 갈드컵 열 거면서`, isReply: true },
    ],
  },
  {
    id: 'bw-5',
    fits: wonBy(3),
    boardTag: '속보',
    title: (c) => `[실시간] ${c.club} ${c.score} 대파 직후 라이벌 팬덤 초상집 분위기 ㅋㅋ`,
    body: (c) =>
      `우승 경쟁 팀 게시판 가보니까 지금 다들 '쟤네 대체 누가 잡냐'면서 멘탈 터져있음 ㅋㅋㅋ ${c.round}R 기준 승점 ${c.points}점 페이스면 진짜 역사 쓴다`,
    comments: () => [
      { text: `남의 팀 불행이 왜 이렇게 달달하냐 ㅋㅋㅋㅋ 우승컵 닦아놓으러 간다` },
      { text: `아직 방심 금지임. 부상만 안 터지고 전술 노출도만 잘 관리하자` },
      { text: `ㄴ ㄹㅇ 여기서 주전 하나 눕는 순간 흐름 확 꺾임. 로테이션 필수`, isReply: true },
    ],
  },
  {
    id: 'bw-6',
    boardTag: '갈드컵',
    title: (c) => `솔직히 ${c.club} 지금 스쿼드+전술이면 역대급 팀 비벼볼 만하지 않냐?`,
    body: (c) =>
      `${c.opp} 상대로 ${c.score} 찍어누르는 거 보니까 그냥 체급 자체가 다름. ${c.mom} 중심으로 시너지 터지니까 패스가 눈 감고도 연결되네 ㄷㄷ`,
    comments: () => [
      { text: `와 벌써 역대급 드립 나오네 ㅋㅋㅋ 트레블 들고 와서 말해라` },
      { text: `ㄴ 어어 긁혔네 ㅋㅋㅋ 시즌 끝나고 3관왕 인증하러 온다 딱 대라`, isReply: true },
      { text: `일단 경기력만 보면 리그 최강 맞는 듯 인정` },
    ],
  },
  {
    id: 'bw-7',
    fits: wonBy(2),
    boardTag: '경기후기',
    title: (c) => `[직관 후기] ${c.opp}전 ${c.score} 대승… 오늘 ${c.mom} 진짜 미친 폼이었음`,
    body: (c) =>
      `전반 초반부터 라인 끌어올려서 숨도 못 쉬게 몰아붙이더라. ${c.mom}(평점 ${c.momRating}) 공 잡을 때마다 관중석에서 탄성 터짐 ㅋㅋ 이 맛에 응원하지`,
    comments: () => [
      { text: `직관 부럽다 ㅠㅠ 오늘 경기 하이라이트만 열 번 돌려보는 중` },
      { text: `전반에 이미 승부 갈린 느낌이라 후반은 마음 편하게 봤네` },
      { text: `ㄴ 다음 원정에서도 이 기세 그대로 이어가자!`, isReply: true },
    ],
  },
  {
    id: 'bw-8',
    fits: wonBy(2),
    boardTag: '개념글',
    title: (c) => `${c.club} 요즘 화력 실화냐? ${c.opp} 상대로도 ${c.score} 완승 ㄷㄷ`,
    body: (c) =>
      `${c.formation} 전환 속도가 리그 평균을 아득히 뛰어넘네. 한 번 흐름 타면 상대 수비진이 정신을 못 차림. 지금 페이스면 골득실 싸움도 압도적일 듯`,
    comments: () => [
      { text: `골득실 벌어지는 속도 보소 ㅋㅋㅋ 우승 경쟁에서 엄청난 무기임` },
      { text: `공격진 시너지가 확실히 물이 올랐다` },
      { text: `ㄴ 벤치에서 들어온 선수들까지 공격 포인트 쌓는 게 진짜 무섭네`, isReply: true },
    ],
  },
  {
    id: 'bw-9',
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 경기 보고 상대 팬들 멘탈 나간 이유 (${c.score})`,
    body: (c) =>
      `점유율·슈팅·압박 전부 완벽하게 눌러버림. ${c.tacticName} 전술이 이렇게까지 매끄럽게 굴러가는 거 오랜만에 본다`,
    comments: () => [
      { text: `상대 감독 인터뷰에서 할 말 잃은 표정 ㅋㅋㅋㅋ` },
      { text: `우리 팀 경기력 요즘 물올라서 보는 맛이 남다름` },
    ],
  },
  {
    id: 'bw-10',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `아니 ${c.mom} 오늘 축구도사 강림했네 ㅋㅋㅋ ${c.opp} 수비수들 단체로 넋 나감`,
    body: (c) =>
      `탈압박 한 번 치고 나가는 순간 경기장 분위기 끝남. ${c.score} 스코어도 스코어인데 내용 자체가 그냥 한 체급 위 클럽이었다 ㄹㅇ`,
    comments: () => [
      { text: `진심 저 폼이면 어느 리그 가도 주전 1픽이다 ㅋㅋㅋ` },
      { text: `상대 풀백 오늘 밤 악몽 꿀 듯 ㄷㄷ` },
      { text: `ㄴ 경기 끝나고 유니폼 교환 부탁하러 가더라 ㅋㅋㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bw-11',
    boardTag: '경기후기',
    title: (c) => `[하이라이트 무한재생] ${c.club}의 ${c.tacticName} 딸깍 완성형 보여준 ${c.opp}전 (${c.score})`,
    body: (c) =>
      `원터치 패스 세 번에 상대 2선·3선이 통째로 무너짐. ${c.formation} 간격이 자로 잰 듯 맞물리니까 공 뺏어도 바로 역습 각이 나온다`,
    comments: () => [
      { text: `전술 숙련도 만렙 찍은 팀이 이런 거구나 싶다` },
      { text: `요즘 경기 끝나고 하이라이트 돌려보는 게 유일한 낙임` },
    ],
  },
  {
    id: 'bw-12',
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 경기 보고 "우승 각 떴다" 느낀 사람 나뿐임? (${c.score})`,
    body: (c) =>
      `원래 대승 다음 라운드에 방심하기 쉬운데 선수들 끝까지 뛰는 거 보소. ${c.mom}(평점 ${c.momRating}) 세리머니 보니까 라커룸 결속력도 역대급인 듯`,
    comments: () => [
      { text: `방심 금지! 그래도 지금 폼이 리그 최강인 건 부정 불가 ㅇㅈ` },
      { text: `이 페이스 그대로 챔스까지 가져가자!!` },
    ],
  },
];

/** 2. Shock Defeat / Loss (6 distinct spicy FMKorea/DC reactions) */
export const LOSS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ls-1',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `[속보] ${c.opp}한테 ${c.score} 쳐발리고 아직도 ${c.formation} 고집하는 감독 수준.jpg`,
    body: () =>
      `공격 전개는 다 막히고 뒷공간은 고속도로 뚫리는데 왜 전술을 안 바꾸냐고 ㅋㅋㅋ 선수들 체력도 바닥인데 교체 타이밍도 느려 터졌음. 다음 라운드도 이 꼬라지면 트럭 보낸다`,
    comments: () => [
      { text: `경질각 씨게 잡히네 ㄹㅇ 명장 호소인 검거 완료` },
      { text: `전술 노출도 확인 좀 해라 제발 ㅠㅠ 상대 감독이 대놓고 카운터 들고 나왔잖아` },
      { text: `ㄴ 맞는 말이긴 한데 다음 경기 이기면 또 '갓독님 죄송합니다' 이럴 애들 천지임 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'ls-2',
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `오늘 ${c.opp}전 보면서 혈압약 2알 먹은 사람 손 들어봐라`,
    body: (c) =>
      `아니 ${c.score} 패배도 빡치는데 경기 내내 백패스만 주구장창 돌리다 역습 쳐맞는 게 말이 됨?? 하프타임에 라커룸에서 대체 무슨 얘기를 한 거냐 진심`,
    comments: () => [
      { text: `손 듭니다 ㅠㅠ 후반 70분부터는 그냥 화면 끄고 싶었음` },
      { text: `공격진 결정력 실화냐고 ㅋㅋㅋ 골대 앞에서 공을 관중석으로 보내네` },
      { text: `ㄴ 솔직히 오늘 상대 키퍼가 야신 모드 켜긴 했음… 운도 없더라`, isReply: true },
    ],
  },
  {
    id: 'ls-3',
    boardTag: '갈드컵',
    title: (c) => `${c.club} 거품 다 빠졌네 ㅋㅋㅋㅋ ${c.opp}한테 ${c.score} 패배 실화냐`,
    body: (c) =>
      `맨날 트레블이니 왕조니 설레발 치더니 결국 ${c.opp}한테 제대로 털렸네 ㅋㅋㅋ 강팀 만나면 귀신같이 작아지는 거 보니까 우승은 글렀다`,
    comments: (c) => [
      { text: `지자마자 귀신같이 기어 나오는 억까단 수준 ㅋㅋㅋ 아직 ${c.rank}위거든?` },
      { text: `ㄴ 아 ㅋㅋㅋ 긁혔네 긁혔어 승점 3점 헌납 잘 봤습니다~`, isReply: true },
      { text: `반박할 수가 없어서 더 빡치네;; 다음 경기 무조건 이겨서 입 닫게 해라` },
    ],
  },
  {
    id: 'ls-4',
    boardTag: '개념글',
    title: (c) => `진지하게 ${c.club} 오늘 패배(${c.score}) 원인 3줄 요약해 준다`,
    body: (c) =>
      `1. ${c.tacticName} 패턴이 이미 리그 전체에 다 읽힘. 2. 주전들 체력 관리 안 돼서 후반 65분 이후 다 걸어 다님. 3. 상대 에이스 전담 마크 안 걸고 방치함. 이 3개 안 고치면 또 진다`,
    comments: () => [
      { text: `이게 진짜 뼈 때리는 정론이네 ㅇㅈ 개추 박고 간다` },
      { text: `다음 라운드는 포메이션이라도 한 번 비틀어서 노출도 좀 빼자` },
      { text: `ㄴ ㄹㅇ 1경기만 변주해도 상대 팀 파훼가 확 줄어드는데 왜 고집을 부리냐`, isReply: true },
    ],
  },
  {
    id: 'ls-5',
    boardTag: '실시간',
    title: (c) => `야 ${c.opp}전 ${c.score} 진 걸로 난리 치지 마라. 시즌은 길다`,
    body: (c) =>
      `강팀도 38경기 치르다 보면 한두 번 미끄러지는 날 있는 거지 벌써 감독 경질 타령이냐 ㅋㅋㅋ 현재 ${c.rank}위(승점 ${c.points})면 충분히 우승권인데 냄비 근성들 진짜`,
    comments: () => [
      { text: `맞말이긴 한데 오늘 경기력이 너무 개판이라 욕 안 할 수가 없었음;;` },
      { text: `ㄴ ㅇㅈ 지더라도 납득이 되게 져야지 오늘 수비는 진짜 자동문이었음`, isReply: true },
      { text: `그래도 다음 라운드 바로 반등하면 분위기 금방 살아남. 믿고 본다` },
    ],
  },
  {
    id: 'ls-6',
    boardTag: '속보',
    title: (c) => `오늘 ${c.club} 수비 라인 근황.txt (고속도로 개통 완료)`,
    body: (c) =>
      `${c.opp} 역습 한 번에 센터백 두 명이 동시에 뚫리는 거 보고 내 눈을 의심함 ㅋㅋㅋ ${josa(c.score, '으로/로')} 끝난 게 다행이지 골키퍼 없었으면 5골 먹혔다 진짜`,
    comments: () => [
      { text: `뒷공간 하이패스 개통 축하드립니다 ㅋㅋㅋㅋ ㅠㅠ` },
      { text: `이적시장 열리면 제발 수비수랑 수미부터 보강하자` },
      { text: `ㄴ 수비수 문제가 아니라 중원 압박이 아예 안 되던데?`, isReply: true },
    ],
  },
  {
    id: 'ls-7',
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 패배… 결정력 실종에 속 터지는 밤`,
    body: () =>
      `찬스는 분명 우리가 더 많이 만들었는데 마무리가 하나도 안 들어가네. 이러다 상대 역습 한 방에 무너지는 패턴 벌써 몇 번째냐 ㅠㅠ`,
    comments: () => [
      { text: `골대 맞고 나올 때 진짜 육성으로 욕 나왔다` },
      { text: `공격수 컨디션이랑 사기 체크 좀 하고 선발 짜자` },
      { text: `ㄴ 다음 라운드엔 꼭 반등해서 승점 챙겨오길`, isReply: true },
    ],
  },
  {
    id: 'ls-8',
    boardTag: '실시간',
    title: (c) => `솔직히 오늘 ${c.opp}한테 진 건 중원 싸움에서 완패한 탓임`,
    body: (c) =>
      `세컨드볼을 하나도 못 따내니까 공격 전개 자체가 끊기네. ${josa(c.formation, '이/가')} 상대 전술에 딱 물린 느낌이라 다음 경기엔 전술 변화가 필요할 듯`,
    comments: () => [
      { text: `ㄹㅇ 중원에서 계속 밀리니까 수비 라인만 죽어나더라` },
      { text: `하프타임에 전술 한 번 틀어봤으면 어땠을까 아쉽네` },
    ],
  },
  {
    id: 'ls-9',
    boardTag: '개념글',
    title: (c) => `[냉정 분석] ${c.club} ${c.round}R 패배(${c.score}), 예방주사로 삼아야 할 이유`,
    body: () =>
      `무패로만 가면 오히려 약점이 가려지는데 오늘 패배로 취약 포지션이랑 체력 관리 문제가 확실히 드러났다. 여기서 흔들리지 않고 바로 다음 경기 잡으면 오히려 약이 됨`,
    comments: () => [
      { text: `맞는 말임. 연패만 안 타면 순위 싸움은 아직 충분함` },
      { text: `감독님이 라커룸 분위기 잘 추슬러주길 믿는다` },
    ],
  },
  {
    id: 'ls-10',
    boardTag: '실시간',
    title: (c) => `오늘 ${c.opp}전(${c.score}) 진짜 억까냐 실력이냐? 솔직히 말해봐라`,
    body: () =>
      `결정적 찬스 두 번 날린 게 너무 뼈아프네… 거기서 한 골만 먼저 넣었어도 경기 양상 완전히 달라졌을 텐데, 상대 역습 한 방에 와르르 무너져 버림`,
    comments: () => [
      { text: `전반전 골대 맞은 순간 오늘 안 되는 날이구나 직감했음 ㅠㅠ` },
      { text: `그래도 후반 수비 집중력 빠진 건 변명 불가다. 정신 바짝 차리자` },
    ],
  },
  {
    id: 'ls-11',
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 패배 직후 라커룸 분위기 어떨지 상상도 안 간다…`,
    body: (c) =>
      `선수들 표정이 경기 끝나고 완전히 굳어 있더라. ${c.round}R 기준 ${c.rank}위인데 여기서 사기 꺾여서 연패 타면 시즌 농사 통째로 망함. 다음 경기 무조건 반등해야 된다`,
    comments: () => [
      { text: `인터뷰에서 감독이 선수들 잘 감싸줬으면 좋겠음` },
      { text: `라커룸 연설 한 방으로 분위기 뒤집어 보자!!` },
    ],
  },
  {
    id: 'ls-12',
    boardTag: '갈드컵',
    title: (c) => `[솔직 발언] ${c.club} 요즘 ${c.tacticName} 전술 상대팀한테 다 읽힌 거 아님??`,
    body: (c) =>
      `${josa(c.opp, '이/가')} 시작부터 우리 약점만 집요하게 파고드는데 대응이 한 박자씩 늦더라. 플랜 B 포메이션 하나쯤은 진지하게 준비해야 될 타이밍임`,
    comments: () => [
      { text: `ㅇㅈ 전술 노출도 관리 안 하면 빅매치에서 바로 카운터 맞음` },
      { text: `다음 라운드는 과감하게 포메이션 한 번 틀어보자` },
    ],
  },
];

/** 3. Normal Win / Draw (6 varied angles) */
export const NORMAL_MATCH_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'nm-1',
    fits: isWin,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score} 꾸역승이냐 실력이냐? 솔직 후기 간다`,
    body: (c) =>
      `경기 중간에 살짝 답답하긴 했는데 결국 ${c.mom}(평점 ${c.momRating})${josaOf(c.mom, '이/가')} 해결해 주네 ㅋㅋ 원래 우승하는 팀은 안 풀리는 날에도 승점 꾸역꾸역 챙기는 법임`,
    comments: (c) => [
      { text: `ㅇㅈ 이기면 장땡이지 ㅋㅋ 경기력 좋고 지는 것보다 백 배 낫다` },
      { text: `${c.mom} 요즘 폼 진짜 국밥이네 믿고 쓴다` },
      { text: `ㄴ 체력 좀 아껴줘야 될 텐데 혹사당하다 부상 올까 봐 무섭다 ㅠㅠ`, isReply: true },
    ],
  },
  {
    id: 'nm-2',
    fits: (c) => isNotLoss(c) && c.venue !== 'home',
    boardTag: '실시간',
    title: (c) => `${c.opp} 원정에서 ${c.score} 결과면 솔직히 선방한 거 아님?`,
    body: (c) =>
      `${c.opp} 홈 버프 생각하면 쉽지 않은 경기였는데 그래도 승점 챙겼네. 현재 ${c.rank}위(승점 ${c.points}) 흐름 유지하면서 다음 라운드 준비하자`,
    comments: () => [
      { text: `맞음 원정은 원래 안 지는 게 반 먹고 들어가는 거임` },
      { text: `근데 후반에 총공세 눌렀을 때 한 골 더 넣었으면 완벽했을 텐데 아쉽` },
      { text: `ㄴ 욕심부리다 역습 쳐맞고 지는 것보단 깔끔했지 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'nm-3',
    boardTag: '경기후기',
    title: (c) => `오늘 경기 MVP는 ${c.mom} 맞는데 숨은 1등 공신 따로 있지 않냐?`,
    body: (c) =>
      `${c.opp}전 ${c.score} 경기 보면서 느낀 건데 중원에서 패스 뿌려주는 템포가 확 달라졌음. 시너지 연결선 맞춰놓은 효과가 경기장에서 그대로 보이네`,
    comments: () => [
      { text: `ㄹㅇ 케미 올라오니까 삼각 패스가 물 흐르듯 들어가더라` },
      { text: `2D 중계 보면서 전담 마크 거니까 상대 에이스 아예 지워지던데 꿀팁임` },
      { text: `ㄴ 오 그거 체력 좀 빨리 달긴 하던데 후반 60분쯤 교체해주면 딱 좋더라`, isReply: true },
    ],
  },
  {
    id: 'nm-4',
    boardTag: '실시간',
    title: (c) => `${c.round}R ${c.opp}전 ${c.score} 종료… 오늘 골키퍼들 미친 선방쇼 ㄷㄷ`,
    body: () =>
      `양 팀 슈팅 꽤 나왔는데 골키퍼들이 슈퍼세이브를 몇 번을 하냐 ㅋㅋㅋ 보는 입장에선 심장 쫄깃해서 꿀잼이었다`,
    comments: () => [
      { text: `진짜 들어갔다 싶었던 중거리 슛을 손끝으로 쳐내는 거 보고 소리 질렀음` },
      { text: `공격수들 결정력 훈련 좀 더 시켜라 제발;;` },
    ],
  },
  {
    id: 'nm-5',
    boardTag: '개념글',
    title: (c) => `[데이터] ${c.round}R 종료 기준 ${c.club} 승점 ${c.points}점 (${c.rank}위) 페이스 분석`,
    body: (c) =>
      `${c.opp}전 ${c.score} 포함 최근 흐름 나쁘지 않다. 지금 페이스만 안 무너지면 리그 우승이랑 챔스 4위권 경쟁에서 확실히 유리한 고지 점령 가능함`,
    comments: () => [
      { text: `데이터충 개추 ㅋㅋ 이 페이스면 후반기 수석 코치 선임 이후에 더 치고 나갈 듯` },
      { text: `훈련장 원석들도 슬슬 출전 시간 챙겨줘서 다음 시즌 왕조까지 대비하자` },
      { text: `ㄴ ㅇㅈ 지금부터 유망주 키워놔야 오프시즌 유지비도 아끼고 개이득임`, isReply: true },
    ],
  },
  {
    id: 'nm-6',
    fits: isNotLoss,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${c.score}… 감독님 다음 경기엔 로테이션 좀 돌리시죠`,
    body: () =>
      `결과는 나쁘지 않은데 주전 애들 후반 되니까 확실히 다리가 무거워 보임. 벤치 자원들도 폼 괜찮은데 한 번씩 써주면서 체력 안배 가자`,
    comments: () => [
      { text: `ㄹㅇ 컵대회랑 리그 병행하면 주전 혹사 금방 옴` },
      { text: `벤치에서 대기하는 애들 사기 떨어지기 전에 한 경기씩 선발 넣어주자` },
    ],
  },
  {
    id: 'nm-7',
    fits: isWin,
    boardTag: '경기후기',
    title: (c) => `${c.round}R ${c.opp}전 ${c.score}, 화려하진 않았지만 실속 챙긴 경기`,
    body: (c) =>
      `리그 38라운드는 매 경기 대승할 수 없는 법. ${c.mom}(평점 ${c.momRating}) 중심으로 실점 억제하면서 안정적으로 운영한 게 인상적이었다`,
    comments: () => [
      { text: `이런 빡빡한 경기에서 승점 안 흘리는 팀이 결국 우승하더라` },
      { text: `수비 집중력이 시즌 초반보다 확실히 올라온 느낌` },
    ],
  },
  {
    id: 'nm-8',
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 경기 보면서 느낀 점: ${c.tacticName} 숙련도가 확 올랐다`,
    body: (c) =>
      `${c.opp} 상대로도 당황하지 않고 빌드업 풀어가는 거 보니 팀 케미가 단단해졌네. 이제 강팀 원정만 잘 버티면 상위권 굳히기 가능할 듯`,
    comments: () => [
      { text: `선수들 호흡이 갈수록 자연스러워짐` },
      { text: `ㄴ 다음 달 일정 빡세니까 체력 안배만 신경 쓰자`, isReply: true },
    ],
  },
  {
    id: 'nm-9',
    boardTag: '경기후기',
    title: (c) => `[스탯 정리] ${c.club} 현재 ${c.rank}위(승점 ${c.points})… 후반 스퍼트 구간 진입`,
    body: (c) =>
      `${c.opp}전(${c.score})까지 치르며 팀 밸런스가 꽤 안정권에 들어왔다. 이제 승점 6점짜리 상위권 맞대결에서 집중력만 유지하면 목표 달성 가능`,
    comments: () => [
      { text: `순항 중이네! 부상 변수만 안 터지면 좋겠다` },
      { text: `주전 라인업 고정도 좋은데 벤치 조커 활용이 핵심일 듯` },
    ],
  },
  {
    id: 'nm-10',
    boardTag: '개념글',
    title: (c) => `오늘 ${c.mom} 숨은 MVP 아니냐? 평점 ${c.momRating} 찍은 이유`,
    body: (c) =>
      `${c.opp} 상대로 ${c.score} 만드는 과정에서 공수 연결고리 역할을 완벽하게 해냄. 스탯에 다 안 잡히는 활동량 덕분에 팀 전체가 편하게 뛰었다`,
    comments: () => [
      { text: `ㄹㅇ 눈에 안 띄는 궂은일 다 해줘서 진짜 고마운 선수` },
      { text: `이런 선수가 있어야 장기 레이스를 버팀` },
    ],
  },
  {
    id: 'nm-11',
    fits: isNotLoss,
    boardTag: '실시간',
    title: (c) => `${c.opp} 상대로 ${c.score} — 내용보다 승점이 중요한 구간 돌입했다`,
    body: (c) =>
      `${c.round}R 넘어가면서 체력전 시작됐네. 화려한 패스워크도 좋지만 지금처럼 실리 챙기면서 ${c.rank}위(승점 ${c.points}) 버티는 운영이 진짜 명장 스타일임`,
    comments: () => [
      { text: `맞음. 시즌 막판 가면 저 1점 3점이 우승을 가르더라` },
      { text: `수비 라인 집중력 끝까지 유지한 거 칭찬한다` },
    ],
  },
  {
    id: 'nm-12',
    fits: isWin,
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.club} 벤치에서 투입된 조커들이 경기 살렸다 (${c.score})`,
    body: (c) =>
      `후반 65분 이후 다리 풀릴 때쯤 교체 카드가 제대로 먹혔네. ${c.mom}(평점 ${c.momRating})이랑 호흡 맞으면서 경기 템포가 확 살아남`,
    comments: () => [
      { text: `스쿼드 뎁스 두꺼워진 티가 확 난다 ㅋㅋ` },
      { text: `벤치 멤버 사기 관리 잘해둔 보람이 있네` },
    ],
  },
  {
    id: 'nm-13',
    boardTag: '개념글',
    title: (c) => `[잔잔한 호평] ${c.club}의 ${c.formation}, 이제는 리그에서도 손꼽히는 조직력`,
    body: (c) =>
      `${c.opp}전(${c.score})에서 위기가 몇 번 있었는데도 라인 간격이 전혀 안 무너지더라. 선수들이 서로 눈빛만 봐도 움직이는 수준까지 올라온 듯`,
    comments: () => [
      { text: `시너지 4선+ 맞춰놓은 효과가 경기력에서 그대로 나오네` },
      { text: `이 멤버 오래오래 같이 뛰었으면 좋겠다 ㅠㅠ` },
    ],
  },
];

/** 4. Golden Boot / Assist / League Leaders Debate (5 distinct angles) */
export const GOLDEN_RACE_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'gr-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `[득점왕 갈드컵] ${c.player}(${c.goals}골) vs ${c.otherPlayer}(${c.otherGoals}골) 누가 먹냐??`,
    body: (c) =>
      `${c.round}R까지 ${c.club}의 ${josa(c.player, '이/가')} ${c.goals}골 ${c.assists}도움 찍고 있는데 ${c.otherClub} ${c.otherPlayer}(${c.otherGoals}골) 추격도 만만치 않네 ㅋㅋ 올 시즌 골든부트 누구한테 걸래?`,
    comments: (c) => [
      { text: `닥전이지 ㅋㅋ ${c.player} 요즘 슈팅 감각 보면 골대가 넓어 보일 듯` },
      { text: `솔직히 팀 지원 생각하면 ${josa(c.otherPlayer, '이/가')} 더 대단한 거 아니냐?` },
      { text: `ㄴ 뭔 개소리야 ㅋㅋㅋ 스탯으로 증명하는 ${josa(c.player, '이/가')} 압살이지`, isReply: true },
    ],
  },
  {
    id: 'gr-2',
    boardTag: '개념글',
    title: (c) => `아니 ${c.player} 벌써 공격포인트 ${c.goals + c.assists}개 실화냐?? 리그 폭격기 ㄷㄷ`,
    body: (c) =>
      `${c.goals}골 ${c.assists}도움에 평균 평점 ${c.playerRating}… 그냥 경기장 나가면 기본 1인분 이상 깔고 들어가네. 상대 수비수들 경기 전에 악몽 꿀 듯`,
    comments: () => [
      { text: `진짜 스탯 괴물이 따로 없네 ㅋㅋㅋ 월드베스트 XI 예약 완료` },
      { text: `저런 선수를 상대로 클린시트 띄우는 수비수가 있긴 하냐` },
      { text: `ㄴ 전담 마크 붙여도 기어코 한 골씩 박더라 무서운 놈`, isReply: true },
    ],
  },
  {
    id: 'gr-3',
    boardTag: '실시간',
    title: (c) => `솔직히 ${c.player}(${c.goals}골 ${c.assists}도움) 없으면 ${c.club} 지금 순위 못 찍었다`,
    body: (c) =>
      `팀 득점 지분 보니까 ${c.player} 비중이 어마어마하네 ㅋㅋㅋ 제발 부상만 당하지 마라. 의료진 24시간 밀착 케어 들어가야 됨`,
    comments: () => [
      { text: `에이스 원맨팀 소리 듣긴 싫은데 팩트라 반박이 안 되네 ㅠㅠ` },
      { text: `ㄴ 에이스가 캐리하고 나머지가 시너지로 받쳐주는 게 원래 강팀 공식임 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'gr-4',
    boardTag: '갈드컵',
    title: (c) => `올해 발롱도르 판도: ${c.player}(평점 ${c.playerRating}) 1순위 맞냐?`,
    body: (c) =>
      `리그 ${c.rank}위 팀에서 ${c.goals}골 ${c.assists}도움이면 개인 스탯은 이미 끝났고, 결국 챔스 토너먼트 활약이랑 트로피 개수가 갈라놓을 듯`,
    comments: (c) => [
      { text: `리그+챔스 더블만 따면 ${c.player} 발롱도르 만장일치 확정임` },
      { text: `아직 타 리그 괴물들도 있어서 방심 못 함. 챔스 가서 직접 찍어 눌러야 됨` },
    ],
  },
  {
    id: 'gr-5',
    boardTag: '개념글',
    title: (c) => `요즘 ${c.player} 폼 보면 상대팀 감독들 전술 회의할 때 한숨만 쉴 듯 ㅋㅋ`,
    body: (c) =>
      `평점 ${c.playerRating}에 공격P ${c.goals + c.assists}개면 막을 방법이 없잖아 ㅋㅋㅋ 압박하면 패스 찔러주고 물러서면 중거리 꽂아버리는데 어쩌라고`,
    comments: () => [
      { text: `진짜 사기캐 수준이네 ㅋㅋㅋ 드래프트/영입 대성공이다` },
      { text: `부상 방지 부적이라도 붙여놔라 진심으로` },
    ],
  },
];

/** 5. Unsung Hero (GK clean sheets / Defender / Midfield assist machine) — prevents same 1 star repeating! */
export const UNSUNG_HERO_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'uh-1',
    boardTag: '개념글',
    title: (c) => `맨날 공격수만 빨지 말고 ${c.player}(평점 ${c.playerRating}) 좀 찬양해라 ㄹㅇ`,
    body: (c) =>
      `공격수들 스포트라이트 다 가져가는 동안 뒤에서 묵묵히 ${c.cleanSheets > 0 ? `클린시트 ${c.cleanSheets}회` : `평점 ${c.playerRating}`} 쌓아주는 ${josa(c.player, '이/가')} 진짜 팀의 척추임. 얘 빠지면 수비 바로 무너진다`,
    comments: () => [
      { text: `ㅇㅈ 축잘알 등판했네 ㅋㅋㅋ 진짜 팀 우승시키는 건 저런 언성 히어로임` },
      { text: `경기 때마다 결정적 클리어링/선방으로 승점 몇 점을 벌어다 준 거냐` },
      { text: `ㄴ 연봉 두 배로 올려줘라 진짜 국밥 그 자체`, isReply: true },
    ],
  },
  {
    id: 'uh-2',
    boardTag: '실시간',
    title: (c) => `${c.club} 통곡의 벽 ${c.player} 근황 (OVR ${c.playerOvr} 체감 95급)`,
    body: (c) =>
      `스탯 창에 골이 안 찍혀서 그렇지 오늘도 상대 공격수 주머니에 넣고 다님 ㅋㅋㅋ ${c.player} 덕분에 라인 올려서 공격적으로 밀어붙일 수 있는 거다`,
    comments: () => [
      { text: `상대 9번 스트라이커 경기 내내 투명인간 만들어버리네 ㄷㄷ` },
      { text: `시너지 연결선까지 딱 맞으니까 실효 OVR 미쳐 날뜀` },
    ],
  },
  {
    id: 'uh-3',
    boardTag: '경기후기',
    title: (c) => `솔직히 어시스트 ${c.assists}개 뿌리는 ${josa(c.player, '이/가')} 진짜 본체 아니냐??`,
    body: (c) =>
      `골 넣는 애들만 하이라이트 나오는데, 그 찬스를 밥 떠먹여 주듯 만들어주는 게 ${c.player}(평점 ${c.playerRating})임. 패스 궤적이 그냥 레이저 유도탄 수준`,
    comments: () => [
      { text: `키패스 수치 보니까 미쳤더라 ㅋㅋㅋ 중원 사령관 그 자체` },
      { text: `저런 도우미 있으면 공격수 할 맛 나겠네 ㄹㅇ` },
    ],
  },
  {
    id: 'uh-4',
    boardTag: '개념글',
    title: (c) => `오늘도 묵묵히 1인분 이상 해주는 ${c.player}… 이런 선수가 롱런함`,
    body: (c) =>
      `기복 없이 매 라운드 평점 ${c.playerRating} 꾸준히 찍어주는 게 제일 무서운 거다. 큰 경기 갈수록 ${c.player} 같은 유형이 진짜 빛을 발함`,
    comments: () => [
      { text: `기복 없는 게 최고 재능이지 ㅇㅈ` },
      { text: `3시즌 왕조 갈 거면 이런 핵심 축 절대 팔면 안 됨` },
    ],
  },
];

/** 6. Title / Top 4 / Standings Race Drama (5 angles) */
export const TITLE_RACE_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tr-1',
    boardTag: '실시간',
    title: (c) => `현재 리그 순위표 실화냐 ㅋㅋㅋ ${c.club}(${c.rank}위) vs ${c.otherClub}(${c.otherRank}위) 피 터지네`,
    body: (c) =>
      `${c.round}R까지 왔는데 선두권 승점 차가 종이 한 장 차이임 ㄷㄷ 한 경기만 삐끗해도 순위 확 뒤집히겠네. 올해 우승 경쟁 진짜 역대급 꿀잼이다`,
    comments: (c) => [
      { text: `남은 맞대결 1경기가 승점 6점짜리 결승전임 ㄹㅇ` },
      { text: `${c.otherClub} 쟤네도 왜 이렇게 안 미끄러지냐 질겨 터졌네 ㅋㅋ` },
      { text: `ㄴ 우리가 먼저 전승 박아버리면 끝남 쫄지 마라`, isReply: true },
    ],
  },
  {
    id: 'tr-2',
    boardTag: '개념글',
    title: (c) => `${c.club} 현재 ${c.rank}위 (승점 ${c.points}) ··· 이대로면 챔스 직행 넘어 우승 각?`,
    body: (c) =>
      `시즌 초반엔 반신반의했는데 ${c.round}라운드까지 이 순위 유지하는 거 보면 절대 우연이 아님. 득실차랑 경기 내용 둘 다 우승팀 폼 제대로 올라왔다`,
    comments: () => [
      { text: `지금 페이스 그대로 가면 트로피 무조건 하나 이상 든다` },
      { text: `후반기 체력 싸움+이적시장 보강이 진짜 승부처임` },
    ],
  },
  {
    id: 'tr-3',
    boardTag: '갈드컵',
    title: (c) => `솔직히 지금 리그에서 ${c.club} 잡을 팀이 있긴 함?? (${c.rank}위 · 승점 ${c.points})`,
    body: (c) =>
      `우승 후보라던 팀들 다 한 번씩 미끄러지는데 ${c.club}만 꾸준히 승점 쌓고 있네 ㅋㅋㅋ 이러다 조기 우승 확정하는 거 아니냐`,
    comments: () => [
      { text: `설레발 금지 제발!! 펨코에서 설레발 치면 바로 연패 박는 게 국룰임` },
      { text: `ㄴ ㄹㅇ 당장 글 내려라 액땜해야 됨 ㅋㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'tr-4',
    boardTag: '속보',
    title: (c) => `[순위표 정리] ${c.round}R 기준 UCL 진출권(TOP 4) 전쟁 개꿀잼이네 ㄷㄷ`,
    body: (c) =>
      `4위 안에 못 들면 다음 시즌 챔스도 못 나가고 오프시즌 상금도 반토막인데 지금 중상위권 팀들 눈 뒤집혀서 뛰는 중 ㅋㅋㅋ ${josa(c.club, '은/는')} 일단 ${c.rank}위 사수하자`,
    comments: () => [
      { text: `왕조 모드 할 거면 TOP 4는 진짜 목숨 걸고 지켜야 됨` },
      { text: `챔스 상금 차이가 오프시즌 이적 실탄을 갈라놓더라` },
    ],
  },
];

/** 7. Rival Slump & NFS Tease (5 spicy angles) */
export const RIVAL_SLUMP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'rs-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${c.otherClub} 현재 리그 ${c.otherRank}위 근황 ㅋㅋㅋㅋ ${c.otherPlayer} 불쌍해서 눈물난다`,
    body: (c) =>
      `아니 ${c.otherClub} 팀 꼬라지가 왜 저럼?? ${c.otherPlayer}(OVR ${c.playerOvr}) 혼자 통나무 들다가 허리 부러지겠네 ㅋㅋㅋ ${c.nextWinRound}R 이적시장 열리면 바로 탈출 선언할 각임`,
    comments: (c) => [
      { text: `명문 호소인 구단 컷 ㅋㅋㅋㅋ 강등권 체험학습 중이냐` },
      { text: `${c.club} 프런트야 뭐하냐 당장 현금 싸들고 가서 ${c.otherPlayer} 모셔와라!!` },
      { text: `ㄴ 다른 빅클럽이 하이재킹 걸어올 듯 현금 넉넉히 쟁여놔라 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'rs-2',
    boardTag: '이적루머',
    title: (c) => `[찌라시] ${c.otherClub}(${c.otherRank}위) 라커룸 폭파 직전… ${c.otherPlayer} 이적 요청설`,
    body: (c) =>
      `현지 매체에서 슬슬 ${c.otherClub} NFS 잠금 풀릴 거라고 흘리기 시작함 ㅋㅋㅋ 성적 저 모양인데 ${josa(c.otherPlayer, '이/가')} 남고 싶겠냐고 ㄹㅇ`,
    comments: (c) => [
      { text: `${c.nextWinRound}R 이적시장 최대어 등판했네 ㄷㄷ` },
      { text: `솔직히 ${c.otherPlayer} 우리 팀 전술에 딱 맞는데 트레이드 각 보자` },
    ],
  },
  {
    id: 'rs-3',
    boardTag: '갈드컵',
    title: (c) => `오늘도 웃음벨 담당 ${c.otherClub}(${c.otherRank}위) 팬들 생존신고 좀 해봐라 ㅋㅋ`,
    body: (c) =>
      `개막 전엔 우승 후보라며 큰소리치더니 ${c.round}R 기준 ${c.otherRank}위 쳐박혀 있는 거 실화냐 ㅋㅋㅋ 에이스 ${c.otherPlayer}만 낭비 중이네 진심`,
    comments: (c) => [
      { text: `우리 팀 팬인데 할 말이 없다… 그냥 빨리 시즌 끝나고 리빌딩이나 해라 ㅠㅠ` },
      { text: `ㄴ ㅋㅋㅋ 보살이네 그래도 ${josa(c.otherPlayer, '은/는')} 우리가 잘 써줄게~`, isReply: true },
    ],
  },
  {
    id: 'rs-4',
    boardTag: '이적루머',
    title: (c) => `야 ${c.nextWinRound}R 이적시장 때 ${c.otherClub} 털어먹을 준비 된 사람?`,
    body: (c) =>
      `${josa(c.otherClub, '이/가')} ${c.otherRank}위까지 추락해서 핵심 에이스 NFS 풀릴 타이밍 딱 왔음. ${c.otherPlayer} 급매까지 같이 뜨면 진짜 역대급 줍줍 가능`,
    comments: (c) => [
      { text: `현금 아껴둔 보람이 여기서 터지네 ㅋㅋㅋ 바로 대기 탄다` },
      { text: `근데 룰렛에 ${josa(c.otherClub, '이/가')} 떠줘야 협상하지… 운빨 기도 메타 간다` },
    ],
  },
];

/** 8. Adapting Signing Flop / Controversy (4 spicy angles) */
export const ADAPTING_FLOP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'af-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `아니 ${c.player} 저 돈 주고 데려온 거 먹튀 사기 당한 거 아니냐??`,
    body: (c) =>
      `패스는 다 따로 놀고 볼 터치는 튕겨 나가고 ㅋㅋㅋ 적응기 ${c.remAdapt}경기 남았다고 쉴드 치는 애들 다 나와봐라. 전 소속팀에서 잘하던 애 맞냐고 ㄹㅇ`,
    comments: (c) => [
      { text: `환불 버튼 어디 있냐 ㅋㅋㅋㅋ 적응기 끝나고도 저러면 역사급 먹튀 등극임` },
      { text: `ㄴ 야 시스템상 적응기 동안 시너지 반토막+실효 OVR -1이라 원래 그럼 ㅋㅋ 냄비 근성 ㄷㄷ`, isReply: true },
      { text: `난 ${c.player} 코인 존버한다. ${c.remAdapt}경기 뒤에 떡상해서 입 다물게 해줄 듯` },
    ],
  },
  {
    id: 'af-2',
    boardTag: '실시간',
    title: (c) => `${c.player} 오늘 경기력 보고 솔직히 불안한 사람 나뿐이냐;;`,
    body: (c) =>
      `기대 엄청 했는데 아직 팀 전술에 전혀 못 녹아드는 느낌임. 일단 적응기 ${c.remAdapt}경기만 딱 더 지켜본다. 그때도 이러면 벤치행 가야 됨`,
    comments: () => [
      { text: `처음 온 애가 바로 씹어먹는 게 더 이상하지 ㅋㅋ 조금만 기다려줘라` },
      { text: `출전시켜야 적응기가 빨리 풀리니까 하위권 팀 상대로 계속 내보내야 됨` },
    ],
  },
  {
    id: 'af-3',
    boardTag: '경기후기',
    title: (c) => `[변호] ${c.player} 억까 그만해라 아직 적응기 ${c.remAdapt}경기 남았다`,
    body: () =>
      `새 리그·새 전술 와서 1~2경기 부진한 걸로 벌써 먹튀 낙인찍는 거 레전드네 ㅋㅋㅋ 적응기 풀리고 시너지 연결되면 바로 1인분 이상 할 놈임`,
    comments: (c) => [
      { text: `ㄹㅇ 몇 경기 뒤에 다들 사과문 박으러 올 각 보임 ㅋㅋ` },
      { text: `사과문 쓸 준비 완료. 제발 좀 터져다오 ${c.player}야 ㅠㅠ` },
    ],
  },
  {
    id: 'af-4',
    boardTag: '갈드컵',
    title: (c) => `${c.player} 전 소속팀 팬인데 ㅋㅋㅋㅋ 거기서도 초반엔 저랬음`,
    body: (c) =>
      `우리 팀 있을 때도 처음 3경기는 진짜 답답했는데 시너지 맞기 시작하니까 리그 찢더라. 적응기 ${c.remAdapt}경기만 참고 써봐라 후회 안 함`,
    comments: () => [
      { text: `친정팀 팬 A/S 후기 개추 ㅋㅋㅋ 믿고 몇 경기 더 굴려본다` },
      { text: `아니 불량품 팔아놓고 이제 와서 포장하는 거 아니냐고 ㅋㅋㅋ` },
    ],
  },
];

/** 9. Training Ground / Awakening / Veteran Aging (5 angles) */
export const TRAINING_AND_VET_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tv-1',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `[충격] ${c.player} OVR ${c.ovrBefore}→${c.playerOvr} (+${c.ovrGain}) ㅋㅋㅋㅋ 감독이 연금술사냐??`,
    body: (c) =>
      `원석 데려다가 훈련장에 박아두더니 그냥 월드클래스로 개조해버렸네 ㅋㅋㅋ ${c.club} 스카우트 팀 노벨상 줘라 ㄹㅇ`,
    comments: () => [
      { text: `시너지 4선 딱 맞춰서 키운 거 보소… 게임 제대로 할 줄 아네` },
      { text: `ㄴ 심지어 각성 상승분은 오프시즌 유지비 50% 감면이라며? 진짜 날먹 육성 레전드네 ㅋㅋ`, isReply: true },
      { text: `우리 팀이었으면 진작 벤치 썩히다 팔았을 텐데 개부럽다 진심;;` },
    ],
  },
  {
    id: 'tv-2',
    boardTag: '실시간',
    title: (c) => `훈련장 영상 떴는데 ${c.player} 요즘 폼 미쳤더라 ㅋㅋ 각성 코인 풀매수 간다`,
    body: () =>
      `볼 터치랑 슈팅 임팩트가 몇 주 전이랑 아예 다름. 주포지션+시너지 4선 유지하면서 빅매치 한 번만 터뜨리면 진짜 대각성 각이다`,
    comments: (c) => [
      { text: `⚡꿈틀 뜬 거 보고 나도 바로 코인 탑승함 ㅋㅋ +8 이상 기원` },
      // v12.81.0: from 30 (new age) the step-up is a roll — 30~31 at least hold, 32+ a late bloom or a hold
      {
        text:
          c.playerAge + 1 >= 32
            ? `베테랑이라 보장은 없는데 꿈틀이면 오프시즌에 늦게 핀 꽃 한 번 노려볼 만함`
            : c.playerAge + 1 >= 30
              ? `시즌 안에 안 터져도 오프시즌에 최소 유지는 한다 잘하면 +2`
              : `설령 시즌 안에 안 터져도 오프시즌 +2~+3 스텝업 보장이라 손해 없음 개꿀`,
      },
    ],
  },
  {
    id: 'tv-3',
    boardTag: '개념글',
    title: (c) => `진지하게 ${c.player}(${c.playerAge}세) 후반 체력 빠지는 거 보니까 세대교체 준비해야 될 듯`,
    body: () =>
      `클래스는 여전히 지리는데 65분 넘어가면 확실히 발이 무거워지네 ㅠㅠ 다음 시즌 오프시즌에 노화 오기 전에 훈련장에서 후계자 하나 미리 키워두자`,
    comments: () => [
      { text: `베테랑들도 성적 좋으면 에이징 방어 된다더라! 평점 잘 챙겨주자` },
      { text: `그래도 3시즌 왕조 생각하면 유스랑 20대 초반 미리 심어놓는 게 정배임` },
    ],
  },
  {
    id: 'tv-4',
    boardTag: '이적루머',
    title: (c) => `[유망주 코인] ${c.otherClub} ${c.playerAge}세 초신성 ${c.otherPlayer}(OVR ${c.playerOvr}) 미쳤네 ㄷㄷ`,
    body: (c) =>
      `나이 ${c.playerAge}살에 벌써 OVR ${c.playerOvr} 찍고 주전 뛰는 거 실화냐 ㅋㅋㅋ 다음 오프시즌 지나면 몸값 천정부지로 뛸 텐데 지금 노려봐야 되는 거 아님?`,
    comments: () => [
      { text: `저런 놈은 원소속 구단도 절대 쉽게 안 놔줌 ㅋㅋ 하이재킹 각오하고 찔러야 됨` },
      { text: `우리 팀 유스 아카데미에서도 80초반 초신성 한 명만 떠줬으면 좋겠다 ㅠㅠ` },
    ],
  },
];

/** 10. Official Transfer / World Big Deal (4 angles) */
export const TRANSFER_DEAL_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'td-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `[오피셜 반응] ${c.club}, ${c.otherClub}에서 ${josa(c.player, '을/를')} 빼온 거 밸붕 아니냐??`,
    body: (c) =>
      `아니 이적시장 열리자마자 ${josa(c.player, '을/를')} 털어가네 ㅋㅋㅋ ${c.otherClub} 보드진 대체 뭐함? 이 정도면 리그 우승 경쟁 끝난 거 아니냐고 ㄹㅇ`,
    comments: () => [
      { text: `돈으로 다 찍어누르네 ㅋㅋ FFP 조사 들어가야 되는 거 아님?` },
      { text: `ㄴ 배아프면 너네도 데려오든가 ㅋㅋ 어림도 없지`, isReply: true },
      { text: `적응기 동안 폼 안 올라오면 바로 먹튀각 잡힘 두고 보자 ㅋ` },
      { text: `솔직히 스쿼드 빈자리 정확히 메운 프런트 완승임` },
    ],
  },
  {
    id: 'td-2',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[충격] ${c.otherClub} ➔ ${c.club} ${c.player}(OVR ${c.playerOvr}) 오피셜 떴다 ㄷㄷ`,
    body: (c) =>
      `진짜 데려올 줄은 몰랐는데 프런트 협상력 미쳤네 ㅋㅋㅋ 기존 스쿼드에 ${c.player}까지 얹어놓으면 상대 수비수들 어쩌라는 거임`,
    comments: (c) => [
      { text: `${c.otherClub} 팬들 지금 뒷목 잡고 쓰러졌을 듯 ㅋㅋㅋㅋㅋ` },
      { text: `어서 와라 ${c.player}!! 적응기만 빨리 털고 리그 찢어보자` },
      { text: `ㄴ 유니폼 마킹 바로 주문 넣었다 ㄹㅇ`, isReply: true },
    ],
  },
  {
    id: 'td-3',
    boardTag: '이적루머',
    title: (c) => `[경쟁 구단 빅딜] ${c.otherClub}, ${josa(c.otherPlayer, '을/를')}(OVR ${c.playerOvr}) 전격 영입 실화냐 ㅋㅋ`,
    body: (c) =>
      `아니 경쟁 구단이 기어코 ${josa(c.otherPlayer, '을/를')} 품어버렸네 ㄷㄷ 이제 쟤네랑 맞대결할 때마다 골치 아파지겠다 진심`,
    comments: () => [
      { text: `전담 마크 걸고 중원부터 압박하면 충분히 막음 쫄지 마라` },
      { text: `ㄴ 그래도 경쟁 구단들이 진짜 전력 보강하는 거 보니까 3시즌 왕조 맛 확 사네 ㅋㅋ`, isReply: true },
      { text: `저 팀 이번 시즌 우승 작정했네 ㄷㄷ` },
    ],
  },
];

/** 11. Tactics Exposure Warning (3 angles) */
export const TACTICS_ALERT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ta-1',
    boardTag: '실시간',
    title: (c) => `야 ${c.streak}경기째 ${c.formation}·${c.tacticName}만 돌리는데 상대가 모를 수가 있냐??`,
    body: () =>
      `현지 분석 칼럼 보니까 경쟁 구단 감독들이 이미 우리 빌드업 루트 다 외워놨다더라 ㅋㅋㅋ 강팀 만나서 전반부터 카운터 쳐맞기 전에 한 번만 변주하자 제발`,
    comments: () => [
      { text: `ㄹㅇ 포메이션이나 전술 하나만 바꿔도 노출도 확 떨어지던데 바로 원래대로 돌리면 또 올라감` },
      { text: `상대 명장 만나서 전술 파훼 터지면 진짜 답도 없더라 미리미리 돌려라` },
      { text: `ㄴ 후반 2D 중계에서 템포랑 전담 마크라도 꼭 손대라`, isReply: true },
    ],
  },
  {
    id: 'ta-2',
    boardTag: '개념글',
    title: (c) => `[경고] ${c.club} 전술 패턴 완전 노출… 다음 강팀전 카운터 주의보`,
    body: (c) =>
      `${c.tacticName} 위력이 좋은 건 맞는데 ${c.streak}연속 똑같이 쓰면 상대 분석팀이 완벽히 대비하고 들어옴. 하위권 상대로 플랜 B 한 번 시험해 보는 게 이득임`,
    comments: () => [
      { text: `3-2-4-1이나 4-2-3-1로 한 경기만 돌려도 숨통 트이더라` },
      { text: `전술 마스터리 수석 코치 데려오면 노출도 부담도 확 줄어들던데 꿀팁` },
      { text: `ㄴ 플랜 B 없는 팀은 38라운드 끝까지 못 버틴다 ㅇㅈ`, isReply: true },
    ],
  },
  {
    id: 'ta-3',
    boardTag: '실시간',
    title: (c) => `상대 팀들이 ${c.club} ${c.formation} 빌드업 경로 다 꿰뚫고 나온 거 보임?`,
    body: (c) =>
      `${c.streak}경기 연속 같은 전술로 밀어붙이니까 요즘 전반부터 압박 타이밍을 칼같이 맞춰 들어오더라. 잠깐만 변칙 포메이션 섞어줘도 상대 수비 확 흔들릴 텐데`,
    comments: () => [
      { text: `전술 노출 경고등 떴을 때 한 번 바꿔주면 바로 풀리더라` },
      { text: `강팀 원정 가기 전에 미리 전술 신선도 챙겨두자` },
    ],
  },
  {
    id: 'ta-4',
    boardTag: '경기후기',
    title: (c) => `[전술 노트] ${c.tacticName} 원툴은 위험하다 — 로테이션 플랜 B 제안`,
    body: (c) =>
      `현재 ${c.streak}연속 동일 패턴 가동 중. 전술 완성도는 높지만 상대 감독들이 맞춤 대응을 준비할 시간을 주고 있다. 1~2경기만 템포를 바꿔도 훨씬 수월해질 것`,
    comments: () => [
      { text: `감독님 전술판 한 번만 뒤집어주세요 제발 ㅋㅋ` },
      { text: `확실히 한 번씩 전술 틀어주면 상대가 당황하는 게 보임` },
    ],
  },
];

/** 12. Rival Betrayal (Former User Player Joining Rival Club — Explosive Main Drama) */
export const RIVAL_BETRAYAL_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'rb-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `[충격 배신] ${c.club} 출신 ${c.player}, 하필 ${c.otherClub} 유니폼 입었다 ㄷㄷㄷ`,
    body: (c) =>
      `아니 갈 데가 없어서 하필 라이벌 ${josa(c.otherClub, '으로/로')} 가냐?? ${c.formerSummary ?? `${c.club}에서 한솥밥 먹던 핵심`}이었는데 배신감 미쳤네 진짜. 다음 홈경기 야유 예약 완료다`,
    comments: (c) => [
      { text: `우리 팀에서 키워놨더니 라이벌로 가네 ㅋㅋㅋ 역대급 배신자 등극` },
      { text: `야유 예약 완료. 다음 맞대결 때 전담 마크로 아예 지워버려라!!` },
      { text: `ㄴ 등번호 마킹한 유니폼 당장 옷장 구석에 쳐박았다 ㄹㅇ`, isReply: true },
      { text: `${c.otherClub} 팬인데 꿀매물 감사합니다~ 친정팀 상대로 골 넣으면 개꿀잼이겠네 ㅋ` },
      { text: `ㄴ 어어 어그로 차단 ㅅㄱ. 우리 경기장 오면 90분 내내 야유 맛 좀 봐라`, isReply: true },
    ],
  },
  {
    id: 'rb-2',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `${josa(c.player, '이/가')} ${josa(c.otherClub, '으로/로')} 갔다는 소식 듣고 멘탈 나간 ${c.club} 팬들.txt`,
    body: (c) =>
      `${josa(c.formerSummary ?? `우리 팀 유니폼 입고 뛰던 선수`, '이/가')} 결국 ${c.otherClub} 오피셜 띄웠음. 이제 우승 경쟁 직접 맞대결에서 적으로 만나야 된다는 게 제일 빡친다`,
    comments: (c) => [
      { text: `재계약비 아끼다 라이벌 전력만 올려준 거 아니냐 보드진 반성해라;;` },
      { text: `ㄴ 에휴 샐러리·재계약비 감당 안 돼서 보낸 건데 하필 ${josa(c.otherClub, '이/가')} 낚아채네 ㅠㅠ`, isReply: true },
      { text: `프로 세계라 이해는 하는데 친정팀 상대로 세리머니만 하지 마라 진심` },
      { text: `다음 맞대결 시청률 폭발 예약이네 ㅋㅋㅋ 복수전 간다` },
    ],
  },
  {
    id: 'rb-3',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `솔직히 ${c.player} ➔ ${c.otherClub} 이적, 우리 팀이 손해냐 이득이냐?`,
    body: (c) =>
      `감정적으로는 개빡치는데 냉정하게 스탯이랑 나이·계약 조건 따져보자. ${c.formerSummary ?? `${c.club} 시절 활약`} 생각하면 아깝긴 한데, 이 돈으로 더 젊은 에이스 키우면 우리가 이길 수도 있음`,
    comments: (c) => [
      { text: `냉정한 척하지 마라 ㅋㅋㅋ ${c.otherClub} 유니폼 입은 사진 보자마자 혈압 올랐잖아` },
      { text: `우리가 더 좋은 성적 내서 ${c.player} 이적 후회하게 만드는 게 최고의 복수임` },
      { text: `ㄴ 맞말 개추! 맞대결 때 ${c.player} 평점 5점대 만들어주자`, isReply: true },
      { text: `근데 ${c.otherClub} 전술이랑 ${c.player} 스타일 은근 잘 맞아서 경계해야 됨` },
    ],
  },
];

/** 13. World Inter-Club Blockbuster Transfers (Mid-season & Offseason) */
export const WORLD_BIG_TRANSFER_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'wbt-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[유럽 빅딜] ${c.otherClub}, ${c.fromClub ?? '타 구단'}에서 ${c.otherPlayer}(OVR ${c.playerOvr}) 전격 영입!`,
    body: (c) =>
      `추정 이적료 ${c.feeM && c.feeM > 0 ? `€${c.feeM}M` : 'FA 자유계약'} 규모로 ${josa(c.otherPlayer, '이/가')} ${c.otherClub} 유니폼을 입었다. 이적시장 마감 직전 터진 대형 오피셜에 유럽 전역이 들썩이는 중`,
    comments: (c) => [
      { text: `${c.otherClub} 또 핵심 포지션 긁어가네 ㅋㅋㅋ 이번 시즌 우승 작정했냐` },
      { text: `${c.fromClub ?? '전 소속팀'} 팬들 지금 뒷목 잡고 쓰러졌을 듯 ㅠㅠ` },
      { text: `ㄴ 이적료 두둑하게 챙겼으니 유망주 리빌딩 들어가겠지 뭐`, isReply: true },
      { text: `우리 팀이랑 챔스나 리그에서 만나면 진짜 빡세겠네 ㄷㄷ` },
    ],
  },
  {
    id: 'wbt-2',
    boardTag: '이적루머',
    title: (c) => `[이적 결산] ${c.otherClub}에 ${c.otherPlayer}(OVR ${c.playerOvr}) 합류… 판도 흔들리나`,
    body: (c) =>
      `취약 포지션이던 자리를 단숨에 ${josa(c.otherPlayer, '으로/로')} 채워버렸네. 단순 이름값이 아니라 팀 밸런스 자체가 한 단계 올라갈 영입이라 상위권 판도 요동칠 각`,
    comments: (c) => [
      { text: `저런 알짜 보강 보니까 우리도 가만히 있으면 안 되겠다` },
      { text: `스탯 보니까 ${c.otherClub} 전술에 딱 들어맞는 유형이더라 무섭네` },
      { text: `ㄴ 그래도 시너지랑 조직력은 우리 팀이 한 수 위임 쫄지 마라`, isReply: true },
    ],
  },
  {
    id: 'wbt-3',
    boardTag: '갈드컵',
    title: (c) => `야 ${c.otherClub} ${josa(c.otherPlayer, '을/를')} 데려왔던데 우리 팀보다 세졌냐?`,
    body: (c) =>
      `이적시장 끝나고 로스터 업데이트된 거 보니까 ${c.otherClub} 라인업 장난 아니네 ㅋㅋㅋ ${c.club} 입장에서 제일 까다로운 대항마 등극한 듯`,
    comments: (c) => [
      { text: `이름값만 보면 무서운데 결국 경기장에서 붙어봐야 앎` },
      { text: `맞대결 때 ${c.otherPlayer} 전담 마크 딱 걸어주면 알아서 잠잠해짐` },
      { text: `ㄴ 타 구단들도 이렇게 계속 강해져야 왕조 도전할 맛 나지 ㄹㅇ`, isReply: true },
    ],
  },
];

/** 14. Late-Season Expiring Contract Drama & Loyalty Discount */
export const FA_CONTRACT_DRAMA_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'fa-1',
    boardTag: '이적루머',
    hotWeight: 2,
    title: (c) => `[재계약 비보] ${c.club} 핵심 ${c.player}, 시즌 종료 후 계약 만료… 빅클럽들 군침`,
    body: (c) =>
      `현지 소식통에 따르면 ${josa(c.player, '과/와')} 구단 간 재계약 협상이 아직 타결되지 않았다. 오프시즌 재계약비를 미리 확보해두지 않으면 공짜 FA로 라이벌 구단에 뺏길 수도 있다는 경고`,
    comments: (c) => [
      { text: `제발 현금 아껴놔라!! ${c.player} 공짜로 라이벌한테 뺏기면 진짜 피눈물 난다` },
      { text: `직접 각성시켜 키운 선수면 충성도 30% 할인 들어가서 그나마 숨통 트인다더라` },
      { text: `ㄴ 그래도 핵심 4~5명 동시에 만료되면 1~2명은 눈물 머금고 포기해야 됨 ㅠㅠ`, isReply: true },
      { text: `우승 상금 많이 타서 여름 재계약 실탄부터 채우자!!` },
    ],
  },
  {
    id: 'fa-2',
    boardTag: '실시간',
    title: (c) => `솔직히 오프시즌 재계약 때 ${c.player} 무조건 잡아야 됨 vs 보내고 리빌딩`,
    body: () =>
      `시즌 막판으로 갈수록 재계약 협상 얘기가 슬슬 나오네. 우승 상금으로 다 잡으면 여름 이적 자금이 바닥날 텐데 감독의 선택이 제일 중요할 듯`,
    comments: () => [
      { text: `에이스는 무조건 잡아야지! 대체자 구하는 게 더 비쌈` },
      { text: `아님 노장이나 출전 불만 있는 애는 과감히 FA로 보내고 보스만·바이아웃 노리는 게 이득` },
      { text: `ㄴ 근데 보낸 선수가 같은 리그 라이벌로 들어가면 멘탈 터진다 조심해라 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'fa-3',
    boardTag: '이적루머',
    title: (c) => `[계약 동향] ${c.player} 에이전트, 타 구단과 물밑 접촉설… 구단 결단 임박`,
    body: (c) =>
      `${c.club} 핵심 자원 ${josa(c.player, '을/를')} 둘러싼 재계약 줄다리기가 길어지고 있다. 오프시즌 정산 전까지 현금 여력을 얼마나 남겨두느냐가 관건`,
    comments: () => [
      { text: `이적시장 막판에 괜히 무리하지 말고 재계약 실탄 챙겨둬야겠다` },
      { text: `성적 상금 최대한 끌어올려서 핵심 축은 꼭 지키자` },
    ],
  },
];

/** 15. Summer Bosman FA & Relegation Buyout Sale */
export const BOSMAN_BUYOUT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'bb-1',
    boardTag: '이적루머',
    hotWeight: 2,
    title: (c) => `[여름 특가 예고] 추락한 ${c.otherClub} 에이스 ${c.otherPlayer}, 바이아웃 €${c.feeM ?? 45}M 발동 임박!`,
    body: (c) =>
      `리그 최하위권으로 추락한 ${c.otherClub}의 핵심 ${c.otherPlayer}(OVR ${c.playerOvr})에게 방출 조항이 열린다. 정가보다 훨씬 싼 꿀매물이라 유럽 빅클럽 간 하이재킹 전쟁이 불가피할 전망`,
    comments: (c) => [
      { text: `NFS 풀리고 바이아웃 €${c.feeM ?? 45}M이면 진짜 미친 혜자 매물이네 ㄷㄷ` },
      { text: `원소속 구단 협상 100% 통과 대신 빅클럽 하이재킹 확률 개높다더라 현금 여유 챙겨라` },
      { text: `ㄴ 여름 이적시장 열리자마자 바이아웃 탭부터 달려간다 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'bb-2',
    boardTag: '개념글',
    title: () => `이번 여름 보스만 자유계약 FA 시장 대어 떴다던데 누구 노릴 거임?`,
    body: () =>
      `이적료 €0M에 계약금만 내고 데려오는 보스만 FA 시장이 열린다. 베테랑 즉시전력감부터 재기 노리는 20대 초반 원석, 그리고 빅클럽 2~3곳과 경매 붙는 초특급 보스만 대어까지 라인업 빵빵함`,
    comments: () => [
      { text: `재계약비로 현금 빠듯할 때 베테랑 FA나 20대 원석 주워오면 개꿀이더라` },
      { text: `보스만 대어는 무조건 입찰 전쟁 붙던데 현금 넉넉할 때만 들어가라 ㅋㅋ` },
      { text: `ㄴ 취약 포지션은 €8M 포지션 스카우팅 돌리는 것도 은근 꿀팁임`, isReply: true },
    ],
  },
  {
    id: 'bb-3',
    boardTag: '실시간',
    title: (c) => `[스카우팅 메모] ${c.otherClub} 강등권 위기… 여름 바이아웃 매물 주시 중`,
    body: (c) =>
      `순위표 하위권에 갇힌 ${c.otherClub}에서 ${c.otherPlayer}의 바이아웃 조항이 발동될 가능성이 높아졌다. 시즌 종료 직후 여름 창이 열리면 치열한 영입전이 예상된다`,
    comments: () => [
      { text: `스쿼드 빈자리 생기면 바이아웃부터 열어보는 게 국룰이지` },
      { text: `현금 여유만 있으면 정가 절반 값에 주전급 보강 가능함` },
    ],
  },
];

/** 16. Dramatic Comeback / 85'+ Late Winner */
export const DRAMATIC_COMEBACK_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'dc-1',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `[극장골 미쳤다!!] ${c.opp}전 ${c.score} 종료 직전 대폭발에 경기장 지붕 날아감 ㄷㄷ`,
    body: (c) =>
      `다 끝난 줄 알고 TV 끄려는데 ${josa(c.mom, '이/가')} 막판 극장골 꽂아넣네 ㅋㅋㅋㅋ 진짜 심장 멎는 줄 알았다. 이게 바로 우승하는 팀의 위닝 멘탈리티지`,
    comments: () => [
      { text: `새벽에 소리 질렀다가 옆집에서 벽 두드림 ㅋㅋㅋㅋㅋ 죄송합니다!!` },
      { text: `후반 막판 총공세 누른 감독 승부수가 그대로 적중했네 ㄹㅇ` },
      { text: `ㄴ 상대 팬들 지금 바닥에 주저앉아 있을 듯 ㅋㅋㅋ 꿀잠 잔다`, isReply: true },
      { text: `이런 경기 한 번 이기면 팀 사기 하늘 뚫고 올라감` },
    ],
  },
  {
    id: 'dc-2',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `오늘 ${c.club} vs ${c.opp} (${c.score}) 올해 최고의 명경기 선정 완료`,
    body: (c) =>
      `끝까지 포기 안 하고 몰아붙여서 결국 승점 3점 낚아채네 ㅋㅋㅋ ${c.mom}(평점 ${c.momRating}) 코너플래그 슬라이딩 세리머니 보고 소름 돋았다`,
    comments: () => [
      { text: `진짜 영화 시나리오 써도 이 정도로는 못 쓴다 ㄷㄷ` },
      { text: `우승 다큐멘터리 찍으면 오늘 경기가 무조건 하이라이트 1번임` },
      { text: `ㄴ 다음 시즌 트로피 보관함에 컵 하나 더 추가할 기세다`, isReply: true },
    ],
  },
  {
    id: 'dc-3',
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `[추가시간 기적] ${c.mom}의 한 방으로 뒤집은 ${c.opp}전 ${c.score} 대역전극`,
    body: (c) =>
      `90분 내내 팽팽하게 맞서던 승부가 종료 직전 단 한 번의 침투로 갈렸다. ${c.club} 선수들의 끝까지 물고 늘어지는 집념이 빛난 밤`,
    comments: () => [
      { text: `심박수 160 찍었다 진짜… 이 팀 응원하면 수명 줄어듦 ㅋㅋ` },
      { text: `후반 교체 투입된 선수들이 경기 흐름을 완전히 뒤집어 놨네` },
    ],
  },
  {
    id: 'dc-4',
    boardTag: '개념글',
    title: (c) => `${c.club} 특: 질 것 같은 경기도 끝내 ${josa(c.score, '으로/로')} 이겨버림 ㅋㅋ`,
    body: (c) =>
      `${c.opp} 상대로 후반 중반까지 답답했는데 막판 집중력이 미쳤다. ${c.mom}(평점 ${c.momRating}) 결정력 한 번 터지니까 경기장 분위기 단숨에 뒤집힘`,
    comments: () => [
      { text: `강팀의 조건 = 안 풀리는 날에도 승점 3점 가져오는 힘` },
      { text: `오늘 골 장면 움짤 100번 돌려보는 중` },
    ],
  },
];

/** 17. Youth Graduate Debut & Touchline Tactics */
export const YOUTH_DEBUT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'yd-1',
    boardTag: '개념글',
    title: (c) => `[유스 맘 오열] 성골 아카데미 출신 ${c.player}(${c.playerAge}세), 1군 무대 완벽 안착!`,
    body: (c) =>
      `구단 유스 출신 ${josa(c.player, '이/가')} 벌써 1군에서 당당히 자기 몫을 해내고 있다. 심지어 성골 유스는 3시즌 내내 재계약 압박도 면제라 왕조 구단의 진짜 보물임`,
    comments: () => [
      { text: `역시 남의 팀 선수 사 오는 것보다 직접 키운 성골이 제일 낭만 있지 ㅠㅠ` },
      { text: `훈련장 슬롯 하나 박아주고 시너지 4선 맞춰주면 +8 대각성도 노릴 만함!` },
      { text: `ㄴ 성골 유스 각성 터지면 구단 레전드 등극 확정이지 ㄹㅇ`, isReply: true },
    ],
  },
  {
    id: 'yd-2',
    boardTag: '경기후기',
    title: (c) => `${c.club} 아카데미 대박 났다 — ${c.player}(${c.playerAge}세) 오늘 움직임 봤음?`,
    body: (c) =>
      `어린 나이인데도 주눅 들지 않고 베테랑들 사이에서 자기 플레이를 펼친다. ${c.player} 중심으로 세대교체 그림이 벌써 그려지기 시작함`,
    comments: () => [
      { text: `유스 콜업 하나 잘 뽑아놓으면 3시즌 내내 든든하더라` },
      { text: `등번호 박고 평생 원클럽맨으로 키워보자!!` },
    ],
  },
  {
    id: 'yd-3',
    boardTag: '실시간',
    title: (c) => `성골 ${c.player}(${c.playerAge}세) 성장 곡선 미쳤네… 곧 주전 꿰찰 기세`,
    body: () =>
      `출전 기회를 받을 때마다 경기 감각이 눈에 띄게 올라온다. 팬들 사이에서는 벌써 차기 주장 후보로 거론되는 중`,
    comments: () => [
      { text: `아카데미 투자한 보람이 제대로 터지네 ㅋㅋ` },
      { text: `오프시즌 성장까지 받으면 진짜 괴물 될 듯` },
    ],
  },
];

export const TOUCHLINE_TACTICS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tt-1',
    boardTag: '개념글',
    title: (c) => `[전술 칼럼] ${c.club} 감독의 터치라인 수싸움, ${c.opp} 에이스를 완벽히 지우다`,
    body: (c) =>
      `${c.formation} 기반 ${c.tacticName} 운영에 경기 중 전담 마크와 템포 조절이 칼같이 들어갔다. 체력 소모 타이밍에 맞춘 교체 카드까지 교과서적인 지휘`,
    comments: () => [
      { text: `상대 핵심 에이스 공 한 번 제대로 못 잡는 거 보고 감탄했음` },
      { text: `후반 65분쯤 리드 잡자마자 잠그기 전환하는 판단력 지렸네` },
      { text: `ㄴ 괜히 총공세 유지하다 동점골 먹히는 초보 감독들이랑 급이 다름`, isReply: true },
    ],
  },
  {
    id: 'tt-2',
    boardTag: '경기후기',
    title: (c) => `하프타임 수정 하나로 경기 뒤집은 ${c.club} 벤치 지휘력 분석`,
    body: (c) =>
      `전반전 막히던 측면을 후반 들어 ${c.tacticName} 템포 변화로 깔끔하게 열어젖혔다. 상대가 대응하기도 전에 승부를 결정지은 노련한 경기 운영`,
    comments: () => [
      { text: `전술 변경 타이밍이 진짜 예술이었음` },
      { text: `라인업만 좋은 게 아니라 벤치 지휘가 확실히 살아있네` },
    ],
  },
  {
    id: 'tt-3',
    boardTag: '개념글',
    title: (c) => `[데이터 줌인] ${c.formation} + ${c.tacticName}, ${c.opp}전 압박 지도가 말해주는 것`,
    body: (c) =>
      `중원 간격을 촘촘히 유지하면서 전환 순간마다 수적 우위를 만들어냈다. ${josa(c.club, '이/가')} 왜 강팀 상대로도 밀리지 않는지 보여준 한 판`,
    comments: () => [
      { text: `공수 밸런스가 진짜 교과서 수준으로 맞물려 돌아감` },
      { text: `다음 빅매치에서도 이 전술 완성도 그대로 보여주길` },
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
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `[티켓팅 지옥] ${c.club} 홈 구장 ${c.selloutStreak ?? 3}연속 전석 매진! 암표값 정가 4배 폭등 실화냐`,
    body: (c) =>
      `예매 오픈 30초 만에 서버 터지고 전석 매진 뜸 ㅋㅋㅋ 평균 관중률 ${c.attendancePct ?? 97}% 찍는다던데 요즘 ${c.club} 직관 표 구하기가 아이돌 콘서트보다 어렵네 진심`,
    comments: (c) => [
      { text: `광클하다가 결제창에서 튕김 ㅠㅠ 암표상들 다 잡아라 진짜` },
      { text: `근데 요즘 ${c.club} 경기력 보면 정가 2배 주고 가도 돈 안 아까움 ㄹㅇ` },
      { text: `ㄴ 매치데이 수익 달달하게 쌓여서 오프시즌 재계약 자금에 큰 보탬 되겠네 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-2',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `유럽 최고 '직관 맛집' ${c.club} — 요즘 경기 보면 왜 관중석 꽉 차는지 단번에 이해됨`,
    body: (c) =>
      `수비만 잠그는 노잼 축구가 아니라 매 경기 쉴 새 없이 두들겨 패니까 홈 팬들 목청이 안 터질 수가 없음. ${c.mom} 골 터질 때마다 경기장 바닥이 울리더라 ㄷㄷ`,
    comments: () => [
      { text: `지난주 직관 갔다 왔는데 전반 20분 만에 표값 본전 뽑고 남았음 ㅋㅋㅋ` },
      { text: `이런 공격 축구 하면 신규 팬 유입은 알아서 따라오는 거지` },
      { text: `ㄴ 오프시즌 티켓 흥행 보너스 제대로 터질 각이다`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-3',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `[매출 신기록] ${c.player} 유니폼·홈 티켓 판매 구단 역대 최고치 경신 ㄷㄷ`,
    body: (c) =>
      `경기장 주변 10명 중 7명이 ${c.player} 등번호 마킹 유니폼 입고 돌아다니네 ㅋㅋㅋ 스타 한 명이 구단 티켓 파워랑 브랜드 체급을 통째로 끌어올려 버림`,
    comments: (c) => [
      { text: `메가스토어 가봤더니 ${c.player} 마킹 품절이라 예약 걸고 옴 ㅠㅠ` },
      { text: `이래서 구단이 슈퍼스타랑 프랜차이즈 스타를 꼭 지켜야 하는 거임` },
      { text: `ㄴ 재계약 때 돈 좀 써도 티켓·굿즈로 다 뽑아먹고 남는다 ㄹㅇ`, isReply: true },
    ],
  },
  {
    id: 'tk-boom-4',
    fits: (c) => c.venue !== 'away',
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.club} 홈 구장 응원 소리 중계 뚫고 나오네 ㅋㅋㅋㅋ 원정팀 기죽은 거 보임`,
    body: (c) =>
      `관중률 ${c.attendancePct ?? 96}% 꽉 찬 스탠드에서 90분 내내 떼창 나오니까 상대 선수들 패스 미스 연발함. 홈 구장이 진짜 요새가 따로 없다`,
    comments: () => [
      { text: `현장 있었는데 귀 멍멍할 정도로 분위기 미쳤었음!!` },
      { text: `이게 바로 만원 관중의 힘이지. 홈 무패 행진 가보자` },
    ],
  },
  {
    id: 'tk-boom-5',
    boardTag: '실시간',
    title: (c) => `${c.club} 시즌권 대기자만 수만 명 돌파했다는데 진짜임??`,
    body: (c) =>
      `리그 ${c.rank}위 질주에 화끈한 다득점까지 겹치니까 해외 원정 직관러들까지 몰려드는 중 ㅋㅋ 구단 재무팀 요즘 싱글벙글하겠네`,
    comments: () => [
      { text: `작년에 시즌권 안 끊은 과거의 나 반성해라 ㅠㅠ` },
      { text: `매치데이 수익 든든하게 모아서 여름에 보스만 대어 한 명 더 데려오자!` },
    ],
  },
  {
    id: 'tk-boom-6',
    boardTag: '개념글',
    title: (c) => `[화력 폭발] ${c.club} 직관 가면 최소 3골은 보고 온다는 게 학계의 정설 ㅋㅋ`,
    body: (c) =>
      `${c.opp}전 ${c.score} 포함해서 요즘 홈 경기마다 골 폭죽 터지는 중. ${c.formation} 공격 전개가 워낙 시원시원해서 중립 팬들도 경기 챙겨본다더라`,
    comments: (c) => [
      { text: `타팀 팬인데 인정함. 새벽에 졸릴 때 ${c.club} 경기 틀면 잠 확 깸 ㅋㅋ` },
      { text: `구단 흥행 최고점 찍는 시즌이네 진짜` },
    ],
  },
];

/** 19. Matchday Empty Seats / Slump / Ticket Price Backlash */
export const TICKET_SLUMP_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'tk-slump-1',
    boardTag: '실시간',
    title: (c) => `오늘 ${c.club} 홈 구장 중계 보는데 관중석 군데군데 빈자리 왜 이리 많냐…`,
    body: (c) =>
      `관중률 ${c.attendancePct ?? 68}%대까지 떨어졌다던데 최근 답답한 빈공이랑 연패 겹치니까 팬들도 발길 끊기 시작하네. 분위기 반전 안 되면 티켓 수익 타격 클 듯`,
    comments: () => [
      { text: `돈 내고 직관 갔는데 유효슈팅 2개 보고 오면 다음 주에 누가 가냐고 ㅠㅠ` },
      { text: `일단 화끈하게 한 번 이겨서 분위기부터 살려야 함` },
      { text: `ㄴ 전술이랑 선발 조합 좀 과감하게 바꿔봤으면 좋겠다`, isReply: true },
    ],
  },
  {
    id: 'tk-slump-2',
    boardTag: '경기후기',
    title: () => `[직관 후기] 솔직히 오늘 경기력은 티켓값 아까웠다… 후반 70분부터 조기 퇴장 속출`,
    body: (c) =>
      `${c.opp} 상대로 ${c.score}… 끝까지 응원하려 했는데 공격 의지가 안 보이니까 옆자리 팬들도 하나둘 일어나더라. 홈 팬들한테 미안한 경기였음`,
    comments: () => [
      { text: `비 오는 날 2시간 걸려 갔는데 진짜 허탈하더라…` },
      { text: `다음 홈 경기에서는 제발 뛰는 모습이라도 보여줘라` },
    ],
  },
  {
    id: 'tk-slump-3',
    boardTag: '갈드컵',
    title: (c) => `${c.club} 팬심 식어가는 거 눈에 보이네 ㅋㅋ 직관 열기 작년이랑 딴판임`,
    body: () =>
      `예전엔 표 구하기 하늘의 별 따기였는데 요즘은 경기 당일에도 남는 좌석이 보임. 성적이랑 경기력 둘 다 못 잡으면 구단 흥행도 금방 꺾이는 법이지`,
    comments: () => [
      { text: `팩트라서 반박을 못 하겠네 ㅠㅠ 반등 한 방이 시급하다` },
      { text: `연승 한 번만 타면 다시 꽉 찰 팬들임. 라커룸부터 다잡자` },
    ],
  },
  {
    id: 'tk-slump-4',
    boardTag: '실시간',
    title: () => `"이 경기력에 티켓값이 아깝다" 현지 서포터즈 게시판 들끓는 중`,
    body: (c) =>
      `${c.round}R 현재 리그 ${c.rank}위, 홈 경기 빈자리 증가세에 현지 언론도 구단 흥행 적신호를 보도했다. 선수단과 보드진 모두 위기감을 느껴야 할 시점`,
    comments: () => [
      { text: `팬들 지갑은 공짜가 아니다. 경기장에서 증명해라` },
      { text: `다음 빅매치 이기면 여론 확 바뀐다 제발 정신 차리자` },
    ],
  },
];

/** 20. Commercial / Sponsor / Investment Decision Reactions */
export const COMMERCIAL_EVENT_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'com-pos-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[경영 대박] ${c.commercialHeadline ?? `${c.club} 대형 스폰서 계약 체결!`} 오프시즌 실탄 든든하네 ㅋㅋ`,
    body: (c) =>
      `이번 경영 결정으로 시즌 종료 후 오프시즌 정산에 ${josa(c.commercialCashDeltaM ? `+€${c.commercialCashDeltaM}M` : '두둑한 수익', '이/가')} 반영된다는 소식! 여름 재계약 전쟁 앞두고 진짜 꿀같은 자금이다`,
    comments: () => [
      { text: `보드진 일 처리 폼 미쳤다 ㅋㅋㅋㅋ 여름에 에이스 무조건 지킨다` },
      { text: `시즌 중 돈 풀어서 밸런스 깨는 게 아니라 오프시즌 정산에 딱 들어오는 거 깔끔하네` },
      { text: `ㄴ 이 돈 모아서 보스만 대어랑 핵심 재계약 둘 다 노려보자!`, isReply: true },
    ],
  },
  {
    id: 'com-pos-2',
    boardTag: '개념글',
    title: (c) => `${c.club} 구단 운영 진짜 프로페셔널하네… 스폰서·마케팅까지 완벽`,
    body: (c) =>
      `${c.commercialHeadline ?? `${c.club} 상업 파트너십 성사`}. 경기장 안팎으로 체급이 빅클럽답게 커지는 게 눈에 보인다. 팬들 반응도 대체로 대만족 분위기`,
    comments: () => [
      { text: `재정이 튼튼해야 왕조도 3년 내내 유지되는 법이지 ㅇㅈ` },
      { text: `감독이 전술만 잘 짜는 게 아니라 구단 경영 감각도 수준급이네` },
    ],
  },
  {
    id: 'com-def-1',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `[보드진 대참사ㅋㅋㅋ] ${c.commercialHeadline ?? `${c.club} 스폰서·투자 대형 적자 발생!`}`,
    body: (c) =>
      `아니 하이리스크 승부수 던지더니 결국 먹튀·적자(${c.commercialCashDeltaM ? `-€${Math.abs(c.commercialCashDeltaM)}M` : '손실'}) 터졌네 ㅋㅋㅋㅋ 시즌 끝나고 오프시즌 재계약 자금에서 고스란히 까인다는데 멘탈 나간다 진짜`,
    comments: () => [
      { text: `욕심부리다 제대로 물렸네 ㅠㅠ 안정 계약 갈 걸 왜 베팅했냐고!!` },
      { text: `타팀 팬인데 너무 고소해서 팝콘 뜯는 중 ㅋㅋㅋㅋ` },
      { text: `ㄴ 팩트는 그래도 우승 상금으로 메꾸면 된다는 거임… 제발 우승하자 ㅠㅠ`, isReply: true },
    ],
  },
  {
    id: 'com-def-2',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `${c.club} 재무팀 당장 사퇴해라!! 오프시즌 정산 -€${Math.abs(c.commercialCashDeltaM ?? 6)}M 손실 실화냐`,
    body: (c) =>
      `${c.commercialHeadline ?? '무리한 상업 투자가 대형 적자로 돌아왔다'}. 여름에 주축 한 명 재계약할 돈이 공중분해됐다며 팬 커뮤니티가 완전히 뒤집어졌다`,
    comments: () => [
      { text: `이래서 사기 냄새 나는 고액 제안은 거르라고 했잖아 ㅠㅠ` },
      { text: `다음 경영 이벤트 뜨면 무조건 안전빵 가야겠다 진짜` },
    ],
  },
  {
    id: 'com-mix-1',
    boardTag: '갈드컵',
    title: (c) => `[찬반 격돌] ${c.commercialHeadline ?? `${c.club} 상업화 논란`} — 실리냐 낭만이냐 투표 ㄱㄱ`,
    body: () =>
      `거액 자금 확보 vs 구단 전통·팬심 수호 사이에서 팬덤이 반으로 갈렸다. "돈 없으면 에이스 다 뺏긴다"는 실리파와 "근본 팔아먹었다"는 전통파가 댓글창에서 밤새 싸우는 중`,
    comments: () => [
      { text: `솔직히 재계약 때 돈 없어서 에이스 라이벌팀 가는 거 보느니 돈 버는 게 맞음` },
      { text: `ㄴ 그래도 팬 여론 너무 꺾이면 홈 분위기랑 티켓값 다 무너지는데 선 넘었지`, isReply: true },
      { text: `결국 성적으로 우승컵 들어 올리면 다 해결된다. 경기나 이기자` },
    ],
  },
  {
    id: 'com-scan-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[여론 폭발] ${c.commercialHeadline ?? `${c.club} 구단 운영 논란에 서포터즈 분노!`}`,
    body: () =>
      `무리한 상업 행보가 역풍을 맞으며 선수단 사기와 홈 팬 여론이 동시에 얼어붙었다. 경기장 앞에 항의 걸개까지 등장하며 보드진을 향한 비판이 거세지는 상황`,
    comments: () => [
      { text: `돈 몇 푼 더 벌려다가 라커룸 분위기랑 팬심 둘 다 날려먹었네 ㅋㅋ` },
      { text: `다음 경기 지면 진짜 트럭 시위 각이다` },
    ],
  },
];

/** 21. Severe Squad Turnover / Core Line Dismantling / Fan Exodus (ONLY when genuinely severe!) */
export const SQUAD_EXODUS_TEMPLATES: readonly CommunityPostTemplate[] = [
  {
    id: 'ex-df-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[팬심 붕괴] "철의 포백 수비라인이 무너졌다" ${c.club}, 수비 핵심 줄이탈에 관중석 싸늘`,
    body: (c) =>
      `${c.departedNames ? `${c.departedNames} 등 ` : ''}팀의 골문을 지키던 수비 뼈대를 통째로 갈아엎자 서포터즈가 등을 돌렸다. "정든 수비진을 한순간에 해체해버렸다"며 홈 예매율까지 눈에 띄게 하락하는 중`,
    comments: () => [
      { text: `철의 포백 해체한 날 내 심장도 같이 무너졌다 진짜 ㅠㅠ` },
      { text: `수비 조직력은 돈으로 하루아침에 못 사는데 이걸 다 팔아넘기네` },
      { text: `ㄴ 등번호 마킹해놓은 유니폼만 벌써 몇 벌째 휴지조각이냐고!!`, isReply: true },
      { text: `이러니까 팬들이 정 못 붙이고 티켓 수익도 깎이지…` },
    ],
  },
  {
    id: 'ex-fw-1',
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `[충격 해체] "${c.club} 환상의 공격 라인 해체"… 팬들 '이럴 거면 누굴 보러 직관 가냐' 분노`,
    body: (c) =>
      `팀의 상징이던 공격 주축(${c.departedNames ?? '핵심 공격진'})이 연달아 짐을 싸면서 팬심이 급속도로 식었다. "BBC·MSN급으로 키울 공격진을 자기 손으로 찢어놨다"는 원성이 자자하다`,
    comments: () => [
      { text: `공격 트리오 보는 맛에 매주 직관 갔는데 다 보내버리면 어떡함 ㅠㅠ` },
      { text: `선수단 갈아엎는 것도 적당히 해야지 낭만 1도 없네 진짜` },
      { text: `ㄴ 새로 온 애들이 우승 못 시키면 감독 평생 욕먹는다`, isReply: true },
    ],
  },
  {
    id: 'ex-mf-1',
    boardTag: '개념글',
    hotWeight: 2,
    title: (c) => `${c.club} 중원 심장부 통째로 뜯어냈네… "팀의 색깔이 사라졌다" 팬들 대거 이탈`,
    body: (c) =>
      `중원을 조율하던 핵심 미드필더들(${c.departedNames ?? '주축 미드필더진'})을 연쇄 이탈시키자 구단 정체성 논란이 터졌다. 현지 매체는 "단기 스펙만 쫓다 팬들이 사랑한 팀의 영혼을 잃었다"고 직격했다`,
    comments: () => [
      { text: `중원 사령관들 다 내보내고 나니까 남의 팀 경기 보는 것 같음;;` },
      { text: `이러면 매치데이 티켓 수익 깎이는 게 당연하지. 팬들이 바보냐` },
    ],
  },
  {
    id: 'ex-core-1',
    boardTag: '갈드컵',
    hotWeight: 2,
    title: (c) => `[근본 실종] 원년 핵심 ${c.departedNames ?? '주축들'}까지 다 버린 ${c.club}… 용병 구단 전락 논란`,
    body: () =>
      `개막 원년부터 팀을 지탱하던 주축들을 줄줄이 내보내고 매 창구마다 스쿼드를 갈아엎자 서포터즈의 애정이 식어버렸다. 홈 경기장 빈자리가 늘며 티켓 흥행에도 적신호가 켜졌다`,
    comments: (c) => [
      { text: `내가 응원하던 ${c.club} 멤버 중에 지금 남아있는 선수가 몇 명이나 되냐 진짜 ㅠㅠ` },
      { text: `유니폼 마킹할 선수가 없어서 그냥 노마킹으로 다닌다 ㅋㅋㅋㅋ` },
      { text: `ㄴ 프랜차이즈 스타 최소 2~3명은 끝까지 안고 갔어야지 너무하네`, isReply: true },
    ],
  },
  {
    id: 'ex-churn-1',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `이적 회전목마 실화냐?? 한 시즌에 ${c.turnoverCount ?? 6}명 갈아엎은 ${c.club}, 팬들 "얼굴도 못 외우겠다"`,
    body: () =>
      `이적시장마다 선수단이 통째로 바뀌는 과도한 리빌딩에 팬들이 피로감을 호소하고 있다. 현지 언론은 "잦은 선수단 교체로 유대감이 무너지며 홈 구장 흥행이 하락세"라고 분석했다`,
    comments: () => [
      { text: `응원가 새로 외울 만하면 또 트레이드해버리네 ㅋㅋㅋㅋㅋ` },
      { text: `무슨 축구 구단이 아니라 중고 거래 장터냐고` },
      { text: `ㄴ 솔직히 보강은 좋은데 너무 심하게 갈아엎긴 했음. 팬들 떠날 만함`, isReply: true },
    ],
  },
  {
    id: 'ex-core-2',
    boardTag: '경기후기',
    title: (c) => `"팀의 핵심을 버린 대가"… ${c.departedNames ?? '프랜차이즈 스타'} 떠난 자리, 홈 관중석도 비어간다`,
    body: () =>
      `팬들의 절대적 지지를 받던 핵심 선수들을 떠나보낸 여파가 관중석에서 그대로 드러나고 있다. 구단 수익의 기둥인 매치데이 흥행에도 부정적 영향이 불가피한 상황`,
    comments: () => [
      { text: `그 선수 보러 시즌권 끊었던 팬들 절반은 돌아섰을 듯…` },
      { text: `성골 유스나 남은 원년 멤버라도 꼭 지켜서 팀 근본 되살려라` },
    ],
  },
];

