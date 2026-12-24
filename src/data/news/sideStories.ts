import type { Position } from '../../types/player';
import type { StoryArticle } from '../../types/storyContext';
import { goalAssistText } from '../../utils/goalAssistText';
import { josa, josaOf } from '../../utils/josa';

/**
 * v13.1.0 side stories: everything in the news that is not a match report (awards, market, training, tickets, scorers).
 * Each bank has its own small context; its fields are values the news engine already holds in that branch.
 * Entries are only ever added at the end. The number a story tells (OVR +1, 3경기, €M, 라운드) is a game effect and
 * has to stay in every entry of that bank.
 */
const POSITION_WORD: Readonly<Record<Position, string>> = { GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' };

/** A board post that goes with a side story; the engine adds the author, the tag and the numbers */
export interface SidePost<C> {
  id: string;
  fits?: (c: C) => boolean;
  title: (c: C) => string;
  body: (c: C) => string;
  comments: (c: C) => Array<{ text: string; isReply?: boolean }>;
}

// ── 1) 이달의 선수 · 이달의 감독 ─────────────────────────────────────────

export interface PotmContext {
  player: string;
  position: Position;
  /** the winner's club */
  club: string;
  ourClub: string;
  from: number;
  to: number;
  /** how many rounds the award covers */
  rounds: number;
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  rating: string;
}

export interface MotmContext {
  /** already ends in 감독 */
  manager: string;
  club: string;
  from: number;
  to: number;
  rounds: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  /** signed, "+13" */
  goalDiff: string;
}

/** Reads "13~18R 이달의 시상: 이름(팀) 6경기 · 5골 2도움 · 평점 7.92", or "… 무실점 3 · 평점 …" for a defender */
export function readPotmRecord(
  reason: string | undefined,
): Pick<PotmContext, 'from' | 'to' | 'rounds' | 'apps' | 'goals' | 'assists' | 'cleanSheets' | 'rating'> | null {
  const span = /^(\d+)~(\d+)R/.exec(reason ?? '');
  const numbers = /(\d+)경기 · (?:(\d+)골 (\d+)도움|무실점 (\d+)) · 평점 (\d+\.\d+)$/.exec(reason ?? '');
  if (!span || !numbers) return null;
  const from = Number(span[1]);
  const to = Number(span[2]);
  return {
    from,
    to,
    rounds: to - from + 1,
    apps: Number(numbers[1]),
    goals: Number(numbers[2] ?? 0),
    assists: Number(numbers[3] ?? 0),
    cleanSheets: Number(numbers[4] ?? 0),
    rating: numbers[5],
  };
}

/** Reads "7~12R 이달의 시상: 5승 1무 0패 (승점 16 · 득실 +13)" */
export function readMotmRecord(reason: string | undefined): Omit<MotmContext, 'manager' | 'club'> | null {
  const m = /^(\d+)~(\d+)R.*?(\d+)승 (\d+)무 (\d+)패 \(승점 (\d+) · 득실 ([+-]?\d+)\)$/.exec(reason ?? '');
  if (!m) return null;
  const [from, to, wins, draws, losses, points] = m.slice(1, 7).map(Number);
  return { from, to, rounds: to - from + 1, wins, draws, losses, points, goalDiff: m[7] };
}

/** The prize comes every six rounds, and the shortest league here ends in round 34 */
const morePrizesToCome = (c: PotmContext): boolean => c.to <= 24;
const potmGoals = (c: PotmContext): string => goalAssistText(c.goals, c.assists);
/** "5승 1무": a zero is left out of the sentence */
const recordOf = (c: MotmContext): string =>
  [c.wins > 0 && `${c.wins}승`, c.draws > 0 && `${c.draws}무`, c.losses > 0 && `${c.losses}패`].filter(Boolean).join(' ');

/** v13.1.0 our player is the player of the month. Entries are only ever added at the end. */
export const POTM_OURS_STORIES: ReadonlyArray<StoryArticle<PotmContext>> = [
  {
    id: 'ss-pom-1',
    fits: (c) => c.goals >= 1,
    headline: (c) => `[이달의 선수] ${c.player}, ${c.rounds}라운드 동안 ${potmGoals(c)}`,
    body: (c) =>
      `${josa(c.player, '이/가')} ${c.from}라운드부터 ${c.to}라운드까지 ${c.apps}경기에서 ${josa(potmGoals(c), '을/를')} 올렸습니다. 이달의 선수 트로피와 함께 앞으로 3경기 동안 몸이 가볍습니다(OVR +1).`,
    comments: (c) => [
      { text: `${c.player} 마킹한 유니폼 입고 출근했더니 부장님이 알아봄` },
      { text: 'ㄴ 부장님도 우리 팬이었네 ㅋㅋ 연차 쓰기 쉬워지겠다', isReply: true },
    ],
  },
  {
    id: 'ss-pom-2',
    fits: (c) => c.cleanSheets >= 2,
    headline: (c) => `[이달의 선수] 무실점 ${c.cleanSheets}경기로 받았다, ${c.player}`,
    body: (c) =>
      `${c.club} ${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} 나온 ${c.apps}경기 가운데 ${c.cleanSheets}경기에서 상대가 골을 넣지 못했습니다. 이번 상은 골을 막는 쪽에서 나왔고, 앞으로 3경기 동안 몸도 가볍습니다(OVR +1).`,
    comments: (c) => [
      { text: `골 넣는 애들만 상 받는 줄 알았는데 ${josa(c.player, '이/가')} 받네. 심사위원들 경기 끝까지 보나 봄` },
    ],
  },
  {
    id: 'ss-pom-3',
    headline: (c) => `이달의 선수 트로피, ${c.club} ${josa(c.player, '이/가')} 들었다`,
    body: (c) =>
      `시상 구간은 ${c.from}~${c.to}라운드, 평균 평점은 ${c.rating}입니다. 상을 받은 ${josa(c.player, '은/는')} 앞으로 3경기 동안 OVR +1로 뜁니다.`,
    comments: () => [{ text: '트로피 든 사진 왜 아직 안 올라오냐. 배경화면 바꾸려고 대기 중인데' }],
  },
  {
    id: 'ss-pom-4',
    fits: (c) => Number(c.rating) >= 8,
    headline: (c) => `평균 평점 ${josa(c.rating, '이/가')} 말해 준다, 이달의 선수 ${c.player}`,
    body: (c) =>
      `채점표만 봐도 이유를 알 수 있습니다. ${c.club}의 ${josa(c.player, '이/가')} ${c.apps}경기 평균 ${josa(c.rating, '을/를')} 받아 상을 탔고, 앞으로 3경기 동안 발이 더 가볍습니다(OVR +1).`,
    comments: (c) => [
      { text: `평점 ${c.rating}? 나는 배달 앱에서도 저 점수 받은 적 없다` },
      { text: 'ㄴ 배달 앱은 5점 만점이잖아 ㅋㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-pom-5',
    fits: (c) => c.goals >= 1 && c.assists >= 2,
    headline: (c) => `넣기도 하고 주기도 했다… 이달의 선수 ${c.player}`,
    body: (c) =>
      `최근 ${c.rounds}라운드에서 ${c.club}의 골 기록에 ${c.player}의 이름이 ${c.goals + c.assists}번 적혔습니다(${potmGoals(c)}). 이달의 선수에게는 앞으로 3경기 동안 OVR +1이 따라붙습니다.`,
    comments: (c) => [{ text: `도움 ${c.assists}개 받아먹은 애들은 ${c.player}한테 밥 사라. 최소 소고기` }],
  },
  {
    id: 'ss-pom-6',
    headline: (c) => `${c.club}에서 이달의 선수가 나왔다, 이름은 ${c.player}`,
    body: (c) =>
      `${c.to}라운드가 끝나고 발표된 이름은 ${POSITION_WORD[c.position]} ${c.player}입니다. ${c.apps}경기 평점 ${josa(c.rating, '으로/로')} 뽑혔고, 상과 함께 앞으로 3경기 동안 쓸 OVR +1도 받았습니다.`,
    comments: (c) => [
      { text: '발표 5분 전부터 새로고침 누르고 있었다. 손가락이 먼저 알더라' },
      { text: `ㄴ 나는 ${c.player} 말고 다른 이름 나올까 봐 폰 엎어놓고 있었음`, isReply: true },
    ],
  },
];

/** v13.1.0 the player of the month plays elsewhere. Entries are only ever added at the end. */
export const POTM_OTHERS_STORIES: ReadonlyArray<StoryArticle<PotmContext>> = [
  {
    id: 'ss-pot-1',
    fits: (c) => c.goals + c.assists > 0,
    headline: (c) => `[이달의 선수] ${c.player}, ${c.apps}경기 ${potmGoals(c)}`,
    body: (c) =>
      `${c.from}~${c.to}라운드 이달의 선수는 ${c.club}의 ${c.player}입니다. ${c.apps}경기에서 ${josa(potmGoals(c), '을/를')} 올렸고 평균 평점은 ${c.rating}입니다.`,
    comments: (c) => [
      { text: `판타지 팀에서 ${c.player} 뺀 게 하필 이번 달임 ㅠㅠ` },
      { text: 'ㄴ 나는 주장 완장까지 채웠다가 지난주에 뺐다…', isReply: true },
    ],
  },
  {
    id: 'ss-pot-2',
    fits: (c) => c.cleanSheets >= 2,
    headline: (c) => `골 대신 무실점 ${c.cleanSheets}경기… 이달의 선수는 ${c.player}`,
    body: (c) =>
      `${c.club} ${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} 이달의 선수로 뽑혔습니다. ${c.from}~${c.to}라운드에 ${c.apps}경기를 뛰어 ${c.cleanSheets}경기를 무실점으로 마쳤습니다.`,
    comments: (c) => [{ text: `남의 팀이지만 ${josa(POSITION_WORD[c.position], '이/가')} 상 받는 건 언제 봐도 반갑다` }],
  },
  {
    id: 'ss-pot-3',
    headline: (c) => `이달의 선수 트로피, ${c.club} ${c.player}에게 간다`,
    body: (c) =>
      `${c.from}~${c.to}라운드 ${c.apps}경기에 나와 평균 평점 ${josa(c.rating, '을/를')} 받은 ${POSITION_WORD[c.position]}입니다. ${c.ourClub}에서는 이번 수상자가 나오지 않았습니다.`,
    comments: () => [{ text: '우리 선수 이름 있나 싶어서 끝까지 내려봤는데 광고만 나오더라' }],
  },
  {
    id: 'ss-pot-4',
    fits: (c) => Number(c.rating) >= 8.5,
    headline: (c) => `평균 평점 ${c.rating}… ${c.club} ${c.player}, 이달의 선수`,
    body: (c) =>
      `한 경기만 삐끗해도 나오기 힘든 숫자입니다. ${josa(c.player, '이/가')} ${c.apps}경기 평균 ${josa(c.rating, '으로/로')} ${c.from}~${c.to}라운드 이달의 선수가 됐습니다.`,
    comments: (c) => [{ text: `${josa(c.rating, '이면/면')} 내 대학 학점 두 배쯤 되네 ㅋㅋ` }],
  },
  {
    id: 'ss-pot-5',
    fits: (c) => c.goals >= 5,
    headline: (c) => `${c.apps}경기에 ${c.goals}골… 이달의 선수는 ${c.club} ${c.player}`,
    body: (c) =>
      `${c.from}라운드부터 센 ${c.player}의 골이 ${c.goals}개입니다. ${c.club} 팬들은 요즘 그 이름을 부르다 목이 다 쉬었습니다. 이달의 선수 트로피도 그가 가져갔습니다.`,
    comments: (c) => [
      { text: `저 정도면 상대 수비수가 경기 끝나고 ${c.player}한테 유니폼 바꾸자고 해도 이해함` },
      { text: 'ㄴ 이미 옷장에 몇 벌 있을 듯', isReply: true },
    ],
  },
  {
    id: 'ss-pot-6',
    headline: (c) => `[이달의 선수] 발표 보고 박수 친 쪽은 ${c.club}`,
    body: (c) =>
      `${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} ${c.from}~${c.to}라운드를 평점 ${josa(c.rating, '으로/로')} 마치고 이달의 선수에 뽑혔습니다. ${c.apps}경기에 나와 받은 점수입니다.`,
    comments: () => [{ text: '알림에 "이달의 선수"만 떠서 우리 선수인 줄 알고 버스에서 벌떡 일어남' }],
  },
  {
    id: 'ss-pot-7',
    headline: (c) => `${c.from}라운드부터 ${c.apps}경기, ${josa(c.player, '이/가')} 이달의 선수`,
    body: (c) =>
      `${c.club} ${josa(POSITION_WORD[c.position], '이/가')} 받은 평균 평점은 ${c.rating}입니다. ${c.to}라운드가 끝나고 이름이 불렸고, ${c.club} 라커룸에는 트로피 놓을 자리가 필요해졌습니다.`,
    comments: () => [{ text: '우리 애들도 저거 하나 받아 오면 거실에 자리 만들어 놓는다. 화분 치울 거임' }],
  },
  {
    id: 'ss-pot-8',
    fits: (c) => c.goals >= 3 && c.assists >= 1,
    headline: (c) => `이달의 선수 ${c.player}, 골도 도움도 안 가렸다`,
    body: (c) =>
      `${c.goals}골을 넣고 ${c.assists}골을 도왔습니다. ${c.from}~${c.to}라운드에 ${josa(c.club, '이/가')} 넣은 골을 찾다 보면 ${c.player}의 이름이 자꾸 걸립니다.`,
    comments: (c) => [
      { text: `${c.player} 우리 상대로는 하루만 쉬어 주면 안 되냐. 경기장 약도를 거꾸로 보내 주자` },
      { text: 'ㄴ 거꾸로 봐도 골대는 찾아올 듯', isReply: true },
    ],
  },
  {
    id: 'ss-pot-9',
    fits: (c) => c.assists >= 3 && c.assists > c.goals,
    headline: (c) => `주는 쪽이 받았다, 이달의 선수 ${c.player}`,
    body: (c) =>
      `${c.club} ${c.player}의 ${c.from}~${c.to}라운드 기록에서 눈에 띄는 칸은 골이 아니라 도움입니다. ${c.apps}경기에서 ${c.assists}개를 올리고 평균 ${josa(c.rating, '을/를')} 받았습니다.`,
    comments: () => [{ text: '패스 받는 애들이 상금 절반은 뱉어야 됨. 아니면 짜장면이라도' }],
  },
  {
    id: 'ss-pot-10',
    fits: morePrizesToCome,
    headline: (c) => `이달의 선수 발표, 봉투 안의 이름은 ${c.club} ${c.player}`,
    body: (c) =>
      `${c.to}라운드까지 받은 평균 평점은 ${c.rating}입니다. ${c.ourClub} 선수들은 다음 시상을 기다립니다.`,
    comments: () => [{ text: '봉투 열기 전에 우리 선수 이름으로 바꿔 넣는 상상 다들 한 번씩 하지 않나' }],
  },
  {
    id: 'ss-pot-11',
    fits: (c) => c.goals >= 1 && c.position === 'FW',
    headline: (c) => `${c.club} 공격수 ${c.player}, 골망도 심사위원도 흔들었다`,
    body: (c) =>
      `${c.rounds}라운드 동안 ${josa(potmGoals(c), '을/를')} 남긴 공격수에게 이달의 선수 트로피가 돌아갔습니다. ${c.apps}경기 평균 평점은 ${c.rating}입니다.`,
    comments: (c) => [
      { text: `저 팀이랑 할 때 ${c.player} 있는 쪽만 골대 좁히면 안 됨?` },
      { text: 'ㄴ 그럼 전반엔 저쪽, 후반엔 이쪽이 좁아지겠네', isReply: true },
    ],
  },
  {
    id: 'ss-pot-12',
    fits: (c) => c.position === 'MF',
    headline: (c) => `가운데를 지킨 이름, 이달의 선수 ${c.player}`,
    body: (c) =>
      `${c.club} 미드필더 ${josa(c.player, '이/가')} ${c.from}~${c.to}라운드의 주인공이 됐습니다. ${c.apps}경기 평균 평점 ${c.rating}, 받을 만한 한 달이었습니다.`,
    comments: () => [{ text: '미드필더가 상 받으면 괜히 축구 좀 아는 리그 같아서 좋다' }],
  },
  {
    id: 'ss-pot-13',
    fits: (c) => c.position === 'GK' || c.position === 'DF',
    headline: (c) => `뒤에서 받은 상, ${c.club} ${c.player}`,
    body: (c) =>
      `이달의 선수는 ${POSITION_WORD[c.position]}입니다. ${josa(c.player, '이/가')} ${c.apps}경기에 나와 평균 ${josa(c.rating, '을/를')} 받는 동안 앞에 있던 동료들은 뒤를 덜 돌아봤습니다.`,
    comments: (c) => [{ text: `${josa(POSITION_WORD[c.position], '이/가')} 상 받는 세상… 조기축구 수비수 출신으로서 눈물 난다` }],
  },
  {
    id: 'ss-pot-14',
    headline: (c) => `${c.apps}경기를 채점한 결과, 이달의 선수는 ${c.club} ${c.player}`,
    body: (c) =>
      `${josa(c.player, '은/는')} ${c.from}~${c.to}라운드 ${c.apps}경기에 나와 평균 평점 ${josa(c.rating, '을/를')} 받았습니다. 트로피는 ${josa(c.club, '으로/로')} 갑니다.`,
    comments: () => [
      { text: '내 가계부도 누가 저렇게 여섯 주에 한 번씩 채점해서 상 줬으면' },
      { text: 'ㄴ 너는 벌점이야', isReply: true },
    ],
  },
  {
    id: 'ss-pot-15',
    fits: (c) => c.goals + c.assists >= 7,
    headline: (c) => `${c.apps}경기에서 골 관여 ${c.goals + c.assists}개, 이달의 선수는 ${c.player}`,
    body: (c) =>
      `기록은 ${potmGoals(c)}입니다. ${c.from}라운드에 시작한 ${c.player}의 바쁜 한 달은 트로피 하나를 들고서야 끝났습니다.`,
    comments: (c) => [{ text: `${c.club} 팬들은 요즘 월요일 출근도 할 만하겠다. 부럽다` }],
  },
  {
    id: 'ss-pot-16',
    fits: morePrizesToCome,
    headline: (c) => `이달의 선수는 ${josa(c.club, '으로/로')}, ${josa(c.ourClub, '은/는')} 다음 차례를 본다`,
    body: (c) =>
      `${josa(c.player, '은/는')} ${c.from}라운드부터 ${c.to}라운드까지 ${c.apps}경기를 평점 ${josa(c.rating, '으로/로')} 마쳤습니다. ${c.ourClub} 선수들은 발표를 듣고 다시 훈련장으로 나갔습니다.`,
    comments: () => [{ text: '다음 달 이달의 선수는 우리 팀에서 나온다. 근거는 없고 느낌만 있다' }],
  },
  {
    id: 'ss-pot-17',
    fits: (c) => c.apps >= c.rounds,
    headline: (c) => `결석 없이 받은 상, ${c.player} 이달의 선수`,
    body: (c) =>
      `${c.from}~${c.to}라운드에 ${josa(c.club, '이/가')} 치른 경기마다 ${josa(c.player, '이/가')} 있었습니다. ${c.apps}경기 모두 뛰고 남긴 평균 평점이 ${c.rating}입니다.`,
    comments: () => [{ text: '개근상도 같이 줘라. 나 때는 그게 제일 어려운 상이었다' }],
  },
];

/** v13.1.0 our manager is the manager of the month. Entries are only ever added at the end. */
export const MOTM_STORIES: ReadonlyArray<StoryArticle<MotmContext>> = [
  {
    id: 'ss-mot-1',
    headline: (c) => `[이달의 감독] ${c.manager}, ${c.rounds}라운드에서 승점 ${c.points}점`,
    body: (c) =>
      `${c.from}~${c.to}라운드 승점표 맨 위에 ${josa(c.club, '이/가')} 있었습니다. 성적은 ${recordOf(c)}, 득실은 ${c.goalDiff}입니다. 수상 소식에 라커룸 분위기도 좋아졌습니다(팀 사기 +1).`,
    comments: (c) => [
      { text: `${c.manager} 상패 택배로 받았다는 소문, 내가 방금 만들었다` },
      { text: 'ㄴ 뽁뽁이는 내가 터뜨리게 해줘라', isReply: true },
    ],
  },
  {
    id: 'ss-mot-2',
    fits: (c) => c.losses === 0,
    headline: (c) => `${c.rounds}라운드 무패, ${c.manager}에게 감독상이 왔다`,
    body: (c) =>
      `${c.club}의 ${c.from}~${c.to}라운드 성적은 ${recordOf(c)}입니다. 진 경기가 없는 ${c.manager}에게 이달의 감독상이 돌아갔고, 선수들 기분도 함께 올라 팀 사기 +1입니다.`,
    comments: () => [{ text: '지난번에 전술 욕한 댓글 조용히 지우고 왔다' }],
  },
  {
    id: 'ss-mot-3',
    fits: (c) => c.wins >= 4,
    headline: (c) => `이긴 경기만 ${c.wins}번… ${josa(c.manager, '이/가')} 이달의 감독상을 받았다`,
    body: (c) =>
      `상패와 함께 팀 사기 +1도 따라왔습니다. 승점 ${c.points}점은 ${c.from}라운드부터 ${c.to}라운드까지 리그에서 가장 앞선 성적입니다.`,
    comments: (c) => [
      { text: `${c.wins}번 이기는 동안 같은 티셔츠를 ${c.wins}번 입었다. 티셔츠도 상 줘라` },
      { text: 'ㄴ 이달의 빨래상', isReply: true },
    ],
  },
  {
    id: 'ss-mot-4',
    headline: (c) => `${c.club} 감독실에 상패 하나가 늘었다`,
    body: (c) =>
      `${josa(c.manager, '이/가')} ${c.from}~${c.to}라운드 이달의 감독으로 뽑혔습니다. ${recordOf(c)}에 승점 ${c.points}점, 상패가 도착한 날 라커룸 분위기도 좋아졌습니다(팀 사기 +1).`,
    comments: (c) => [{ text: `우리 단톡방 이름 오늘부터 '${c.manager} 상패 닦는 방'으로 바꿈` }],
  },
];

// ── 2) 훈련장: 플레이스타일 · 유스 ───────────────────────────────────────

export interface StyleUnlockContext {
  player: string;
  position: Position;
  club: string;
  /** the learned style, as the squad screen names it */
  style: string;
}

/** v13.1.0 a player learned a style by playing his role. Entries are only ever added at the end. */
export const STYLE_UNLOCK_STORIES: ReadonlyArray<StoryArticle<StyleUnlockContext>> = [
  {
    id: 'ss-rps-1',
    headline: (c) => `${c.player}, 이제 「${c.style}」까지 한다`,
    body: (c) =>
      `같은 역할을 꾸준히 맡아 온 ${josa(c.player, '이/가')} 「${c.style}」 플레이스타일을 익혔습니다. 한 번 익힌 스타일은 사라지지 않습니다.`,
    comments: (c) => [{ text: `${c.player} 요즘 움직임이 다르다고 지난주에 썼는데 아무도 안 믿었음. 글 끌어올리러 간다` }],
  },
  {
    id: 'ss-rps-2',
    headline: (c) => `책이 아니라 경기에서 배웠다, ${c.player}의 「${c.style}」`,
    body: (c) =>
      `감독이 맡긴 자리에서 계속 뛴 결과입니다. ${c.club}의 ${josa(c.player, '은/는')} 이제 「${c.style}」 유형의 선수이고, 이 스타일은 앞으로도 그대로 남습니다.`,
    comments: () => [
      { text: '한 자리에 박아두길 잘했네. 중간에 바꾸자고 한 사람 나와' },
      { text: 'ㄴ 접니다… 죄송하게 됐다', isReply: true },
    ],
  },
  {
    id: 'ss-rps-3',
    headline: (c) => `「${c.style}」 하나 추가, ${c.player}의 무기가 늘었다`,
    body: (c) =>
      `${c.club} 코치진이 맡긴 역할이 ${c.player}의 몸에 붙었습니다. 새로 익힌 플레이스타일은 「${c.style}」, 시간이 지나도 사라지지 않습니다.`,
    comments: (c) => [{ text: `축구 게임에 나오는 ${c.player} 능력치 좀 올려달라고 게임 회사에 메일 쓰는 중` }],
  },
  {
    id: 'ss-rps-4',
    headline: (c) => `${c.player} 선수 소개에 한 줄이 더 붙었다`,
    body: (c) =>
      `새로 적힌 말은 「${c.style}」입니다. 맡은 역할을 꾸준히 해낸 ${POSITION_WORD[c.position]}에게 붙은 이름이고, 한 번 적힌 스타일은 지워지지 않습니다.`,
    comments: (c) => [{ text: `「${c.style}」 이거 유니폼 뒤에 이름 대신 새겨주면 산다` }],
  },
  {
    id: 'ss-rps-5',
    headline: (c) => `맡긴 역할이 몸에 익었다… ${c.player} 「${c.style}」 습득`,
    body: (c) =>
      `${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} 역할을 반복한 끝에 「${c.style}」 플레이스타일을 얻었습니다. 다른 역할을 맡겨도 이미 익힌 스타일은 없어지지 않습니다.`,
    comments: () => [
      { text: '이런 건 돈 주고도 못 산다. 경기를 뛰어야 생기는 거라' },
      { text: 'ㄴ 이적료로 치면 얼마짜리냐 이거', isReply: true },
    ],
  },
  {
    id: 'ss-rps-6',
    headline: (c) => `사 오지 않고 만들었다… ${c.player}의 「${c.style}」`,
    body: (c) =>
      `이적시장 이야기가 아닙니다. 팀에 있던 ${josa(c.player, '이/가')} 자기 역할을 하면서 「${c.style}」 플레이스타일을 익혔고, 이 스타일은 계속 갖고 갑니다.`,
    comments: (c) => [{ text: `${c.player} 처음 왔을 때 이런 거 할 줄 몰랐잖아. 감독 눈이 무섭다` }],
  },
  {
    id: 'ss-rps-7',
    headline: (c) => `상대 분석지에 새로 적힐 말, ${c.player}의 「${c.style}」`,
    body: (c) =>
      `${josa(c.player, '을/를')} 상대할 팀은 준비할 것이 하나 늘었습니다. ${c.club}에서 맡은 역할로 「${c.style}」 플레이스타일을 익혔고, 이 무기는 사라지지 않고 계속 따라다닙니다.`,
    comments: () => [{ text: '상대 감독 오늘 야근 확정. 커피값은 우리가 못 내준다 ㅋㅋ' }],
  },
  {
    id: 'ss-rps-8',
    headline: (c) => `한 자리를 지킨 ${c.player}, 돌아온 것은 「${c.style}」`,
    body: (c) =>
      `${c.club} 훈련장 게시판에 ${c.player}의 이름 옆으로 「${c.style}」 표시가 붙었습니다. 역할을 꾸준히 해낸 선수만 얻는 플레이스타일이고, 한 번 얻으면 없어지지 않습니다.`,
    comments: (c) => [
      { text: `${c.player} 영상 예전 거랑 요즘 거 나란히 틀어봐라. 다른 사람 같다` },
      { text: 'ㄴ 틀어봤다. 화질도 좋아졌음', isReply: true },
    ],
  },
];

export interface YouthGrowthContext {
  player: string;
  position: Position;
  club: string;
  prevOvr: number;
  ovr: number;
}

/** v13.1.0 one of our academy players grew by playing. Entries are only ever added at the end. */
export const YOUTH_GROWTH_STORIES: ReadonlyArray<StoryArticle<YouthGrowthContext>> = [
  {
    id: 'ss-yg-1',
    headline: (c) => `${c.prevOvr}에서 ${josa(c.ovr, '으로/로')}, 유스 출신 ${josa(c.player, '이/가')} 한 뼘 컸다`,
    body: (c) =>
      `${c.club}에서 꾸준히 경기에 나온 ${POSITION_WORD[c.position]} ${c.player}의 OVR이 ${c.prevOvr}에서 ${josa(c.ovr, '으로/로')} 올랐습니다. 뛸수록 더 자랄 수 있습니다.`,
    comments: (c) => [{ text: `${c.player} 유스 때 사인 받아둔 종이, 코팅하러 간다` }],
  },
  {
    id: 'ss-yg-2',
    headline: (c) => `출전 시간이 키운 유스, ${c.player} OVR ${c.ovr}`,
    body: (c) =>
      `유스에서 올라온 ${josa(c.player, '이/가')} 실전에서 자라고 있습니다. OVR은 ${c.prevOvr}에서 ${josa(c.ovr, '이/가')} 됐고, 경기에 계속 나서면 더 오를 수 있습니다.`,
    comments: () => [
      { text: '감독이 어린 애 계속 쓰길래 왜 저러나 했는데 이래서였네' },
      { text: 'ㄴ 우리 회사도 신입한테 이렇게 기회 좀 주면 좋겠다', isReply: true },
    ],
  },
  {
    id: 'ss-yg-3',
    headline: (c) => `벤치에 앉혀뒀으면 몰랐을 일, 유스 출신 ${c.player}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 믿고 내보낸 경기 수가 숫자로 돌아왔습니다. ${c.player}의 OVR은 ${c.prevOvr}에서 ${josa(c.ovr, '으로/로')}, 뛰는 만큼 더 자랄 수 있는 선수입니다.`,
    comments: () => [{ text: '이 속도로 크면 다음 사인회 줄이 얼마나 길어질지 벌써 무섭다' }],
  },
  {
    id: 'ss-yg-4',
    headline: (c) => `유스 출신 ${c.player}, 축구화가 작아질 때가 됐다`,
    body: (c) =>
      `몸이 아니라 실력 이야기입니다. ${c.club}의 ${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} 경기를 뛰며 OVR ${c.prevOvr}에서 ${josa(c.ovr, '으로/로')} 올라섰습니다. 출전 시간이 성장판인 선수라 아직 더 클 수 있습니다.`,
    comments: () => [{ text: '조카 키 크는 거 보는 기분이다. 볼 때마다 달라' }],
  },
  {
    id: 'ss-yg-5',
    headline: (c) => `${c.club} 유스의 다음 이름, OVR ${c.ovr} ${c.player}`,
    body: (c) =>
      `주말마다 이름이 불린 ${josa(c.player, '이/가')} OVR을 ${c.prevOvr}에서 ${c.ovr}까지 끌어올렸습니다. 여기가 끝은 아닙니다. 더 뛰면 더 자랄 수 있습니다.`,
    comments: (c) => [
      { text: `${c.player} 유니폼 지금 사두면 나중에 자랑할 수 있다. 나는 이미 샀음` },
      { text: 'ㄴ 할인할 때 산 거 다 안다 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-yg-6',
    headline: (c) => `뛰게 했더니 컸다… 유스 출신 ${c.player} OVR ${c.ovr}`,
    body: (c) =>
      `${c.club} 유스에서 시작한 ${POSITION_WORD[c.position]}입니다. 경기에 나설수록 더 자랄 수 있는 선수이고, 이번에는 OVR이 ${c.prevOvr}에서 ${josa(c.ovr, '으로/로')} 올랐습니다.`,
    comments: () => [{ text: '유스 코치님들 오늘 저녁은 비싼 걸로 드세요' }],
  },
];

export interface YouthCallUpContext {
  player: string;
  position: Position;
  club: string;
  ovr: number;
}

/** v13.1.0 an academy player joined the first team. Entries are only ever added at the end. */
export const YOUTH_CALL_UP_STORIES: ReadonlyArray<StoryArticle<YouthCallUpContext>> = [
  {
    id: 'ss-yc-1',
    headline: (c) => `유스 출신 ${c.player}, 1군 라커룸에 자리가 생겼다`,
    body: (c) =>
      `${c.club} ${POSITION_WORD[c.position]} ${c.player}(OVR ${c.ovr})의 이름이 1군 명단에 올랐습니다. 구단에서 자라 적응 기간 없이 바로 뛸 수 있고, 훈련장 집중 육성 효과도 30% 높습니다.`,
    comments: () => [{ text: '라커룸 자리 배정이 제일 궁금함. 옆자리가 주장이면 밥은 잘 얻어먹겠다' }],
  },
  {
    id: 'ss-yc-2',
    headline: (c) => `이적료는 없었다, ${c.club}의 새 얼굴 ${c.player}`,
    body: (c) =>
      `유스에서 올라온 OVR ${c.ovr}의 ${POSITION_WORD[c.position]}입니다. ${josa(c.player, '은/는')} 팀을 이미 알아 적응 기간 없이 바로 나설 수 있고, 훈련장에서 집중 육성을 맡기면 효과가 30% 더 큽니다.`,
    comments: (c) => [
      { text: `공짜로 OVR ${c.ovr}짜리 한 명 생김. 이번 주 최고의 영입 아니냐` },
      { text: 'ㄴ 유스에 들어간 돈은 생각 안 하냐 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-yc-3',
    headline: (c) => `1군 훈련장에 유스 출신 ${c.player} 이름표가 걸렸다`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${josa(c.player, '을/를')} 1군으로 올렸습니다(OVR ${c.ovr}). 적응 기간 없이 바로 쓸 수 있는 선수이고, 훈련장 집중 육성 효과가 30% 높아 키우는 속도도 빠릅니다.`,
    comments: () => [{ text: '유스 경기 보러 다닐 때 같이 서 있던 아저씨들 오늘 다 울었을 듯' }],
  },
  {
    id: 'ss-yc-4',
    headline: (c) => `멀리서 찾지 않았다… ${c.club}, 유스 ${c.player} 1군 콜업`,
    body: (c) =>
      `선수 명단에 새로 적힌 이름은 ${POSITION_WORD[c.position]} ${c.player}, OVR ${c.ovr}입니다. 유스 출신이라 적응 기간이 필요 없고, 집중 육성을 붙이면 훈련 효과가 30% 높습니다.`,
    comments: (c) => [{ text: `${c.player} 등번호 몇 번 받는지 아는 사람? 마킹집 문 닫기 전에 알려줘라` }],
  },
  {
    id: 'ss-yc-5',
    headline: (c) => `유스에서 1군까지, ${c.club} ${c.player}`,
    body: (c) =>
      `같은 엠블럼을 달고 뛰던 유망주가 1군 훈련에 들어갑니다. 훈련장 집중 육성 효과가 30% 높고, ${c.player}(OVR ${c.ovr})${josaOf(c.player, '은/는')} 적응 기간 없이 바로 뛸 수 있습니다.`,
    comments: (c) => [
      { text: `${c.player} 유스 때 경기 보러 갔던 사람 나와라. 자랑할 기회다` },
      { text: 'ㄴ 나. 나까지 관중 열두 명이었음', isReply: true },
    ],
  },
];

// ── 3) 이적시장: 임대 · 매각 · FA · 빅클럽 관심 ──────────────────────────

export interface LoanInContext {
  player: string;
  position: Position;
  club: string;
  from: string;
  ovr: number;
  feeM: number;
}

/** v13.1.0 a six-month loan to us. Entries are only ever added at the end. */
export const LOAN_IN_STORIES: ReadonlyArray<StoryArticle<LoanInContext>> = [
  {
    id: 'ss-ln-1',
    headline: (c) => `${c.from}에서 온 ${c.player}, 6개월만 함께 뛴다`,
    body: (c) =>
      `${josa(c.club, '이/가')} OVR ${c.ovr}의 ${POSITION_WORD[c.position]} ${josa(c.player, '을/를')} 빌려 왔습니다. 기간은 6개월, 임대료는 €${c.feeM}M입니다.`,
    comments: (c) => [
      { text: `6개월짜리 유니폼 마킹하면 바보냐? 벌써 ${c.player} 이름으로 주문했는데` },
      { text: 'ㄴ 바보 맞는데 나도 했음 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-ln-2',
    headline: (c) => `사지 않고 빌렸다… ${c.player}, €${c.feeM}M에 6개월 임대`,
    body: (c) =>
      `원래 소속은 ${c.from}입니다. ${josa(c.player, '은/는')} 6개월 동안 ${c.club}의 ${josa(POSITION_WORD[c.position], '으로/로')} 뛰고, 구단은 임대료로 €${c.feeM}M을 냅니다.`,
    comments: (c) => [{ text: `렌터카도 반년 빌리면 정든다. ${c.player} 반납할 때 울 준비 해라` }],
  },
  {
    id: 'ss-ln-3',
    headline: (c) => `짐은 반년 치만, ${c.club}에 온 ${c.player}`,
    body: (c) =>
      `${c.from}에서 건너온 ${c.player}(OVR ${c.ovr})의 계약은 6개월 임대입니다. ${josa(c.club, '이/가')} 낸 임대료는 €${c.feeM}M이고, 그 돈으로 ${POSITION_WORD[c.position]} 한 자리를 채웠습니다.`,
    comments: () => [{ text: '6개월이면 구단 카페 쿠폰 두 장은 채우겠다. 도장 두 개씩 찍어드려라' }],
  },
  {
    id: 'ss-ln-4',
    headline: (c) => `${c.player} 6개월 임대, 값은 €${c.feeM}M`,
    body: (c) =>
      `${c.from} 소속 ${POSITION_WORD[c.position]} ${josa(c.player, '이/가')} ${c.club} 훈련장에 들어왔습니다. OVR은 ${c.ovr}, 함께 뛰는 기간은 6개월입니다.`,
    comments: (c) => [{ text: `€${c.feeM}M에 OVR ${josa(c.ovr, '이면/면')} 이건 거의 공유 자전거 요금이다` }],
  },
  {
    id: 'ss-ln-5',
    headline: (c) => `${c.club}의 새 식구 ${c.player}, 계약서엔 6개월`,
    body: (c) =>
      `임대료 €${c.feeM}M에 ${c.from}의 ${c.player}(OVR ${c.ovr})${josaOf(c.player, '을/를')} 데려왔습니다. 6개월이 지나면 돌아가는 조건입니다.`,
    comments: (c) => [
      { text: `6개월 뒤에 ${c.from}에 안 돌려주고 모른 척하면 안 되나` },
      { text: 'ㄴ 도서관 책도 연체료 붙는다 ㅋㅋㅋ', isReply: true },
    ],
  },
];

export interface CashSaleContext {
  player: string;
  position: Position;
  club: string;
  to: string;
  ovr: number;
  feeM: number;
}

/** v13.1.0 we sold a player for big money. Entries are only ever added at the end. */
export const CASH_SALE_STORIES: ReadonlyArray<StoryArticle<CashSaleContext>> = [
  {
    id: 'ss-sl-1',
    headline: (c) => `[오피셜] ${josa(c.to, '이/가')} €${c.feeM}M을 냈다, ${c.player} 이적`,
    body: (c) =>
      `${c.club}의 ${POSITION_WORD[c.position]} ${c.player}(OVR ${c.ovr})${josaOf(c.player, '이/가')} 유니폼을 갈아입습니다. 이적료 €${c.feeM}M이 구단 통장에 들어왔고, 이제 그 돈을 어디에 쓸지 정할 차례입니다.`,
    comments: (c) => [
      { text: `€${c.feeM}M이면 보내야지… 하고 유니폼 서랍 열었다가 다시 닫음` },
      { text: 'ㄴ 이름 떼고 입어라. 자국은 남겠지만', isReply: true },
    ],
  },
  {
    id: 'ss-sl-2',
    headline: (c) => `€${c.feeM}M 들어온 날, ${c.club} 라커 하나가 비었다`,
    body: (c) =>
      `자리를 비운 선수는 ${c.player}입니다. ${josa(c.to, '이/가')} €${c.feeM}M을 내고 데려갔습니다. ${josa(c.club, '은/는')} OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '을/를')} 다시 구해야 합니다.`,
    comments: (c) => [{ text: `€${c.feeM}M을 동전으로 쌓으면 어디까지 가냐. 이런 거라도 계산해야 덜 슬프다` }],
  },
  {
    id: 'ss-sl-3',
    headline: (c) => `${c.player}, ${josa(c.to, '으로/로')}… 남은 건 €${c.feeM}M`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${josa(c.player, '을/를')} 보내기로 하고 €${c.feeM}M을 받았습니다. 돈은 생겼지만 OVR ${c.ovr}짜리 선수가 맡던 자리도 함께 비었습니다.`,
    comments: () => [
      { text: '우리 팀 가방 메고 떠나는 사진이라도 올라오면 나 진짜 운다' },
      { text: 'ㄴ 가방은 두고 가라고 해라. 시즌권 사은품이다 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-sl-4',
    headline: (c) => `[오피셜] ${c.player} 매각, 이적료는 €${c.feeM}M`,
    body: (c) =>
      `행선지는 ${c.to}입니다. ${josa(c.club, '은/는')} €${c.feeM}M을 손에 쥐었고, ${POSITION_WORD[c.position]} 한 자리를 새로 채워야 합니다.`,
    comments: (c) => [{ text: `${c.to} 팬들아 ${c.player} 밥 많이 먹여라. 우리는 밥값이라도 아끼련다` }],
  },
  {
    id: 'ss-sl-5',
    headline: (c) => `팔았다, €${c.feeM}M에… ${c.player}의 새 팀은 ${c.to}`,
    body: (c) =>
      `협상은 €${c.feeM}M에서 끝났습니다. ${c.player}(OVR ${c.ovr})${josaOf(c.player, '은/는')} ${c.club} 동료들과 인사를 나누고 짐을 쌌습니다. 빈자리와 돈이 동시에 생긴 하루입니다.`,
    comments: () => [{ text: '단톡방 투표 결과 잘 팔았다 5, 미쳤다 5. 우리 방은 늘 이렇다' }],
  },
  {
    id: 'ss-sl-6',
    headline: (c) => `${c.club}, ${c.player} 보내고 €${c.feeM}M을 받는다`,
    body: (c) =>
      `${josa(c.to, '이/가')} OVR ${c.ovr}의 ${POSITION_WORD[c.position]} 영입을 마쳤습니다. ${josa(c.club, '은/는')} ${c.player}의 이적료로 €${c.feeM}M을 받고, 그 돈으로 다음 선수를 찾습니다.`,
    comments: () => [{ text: '떠난 건 떠난 거고, 그래서 누구 사 올 건데. 퇴근길에 이적 기사만 열 개째 봄' }],
  },
];

export interface FaReleasedContext {
  player: string;
  position: Position;
  /** the club he left */
  from: string;
  ovr: number;
  /** signing bonus */
  bonusM: number;
}

/** v13.1.0 the announced star became a free agent. Entries are only ever added at the end. */
export const FA_RELEASED_STORIES: ReadonlyArray<StoryArticle<FaReleasedContext>> = [
  {
    id: 'ss-fr-1',
    headline: (c) => `[오피셜] ${c.player}, ${josa(c.from, '와/과')} 결별… FA로 나왔다`,
    body: (c) =>
      `OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '이/가')} 이적료 없이 시장에 나왔습니다. 계약금 €${c.bonusM}M이면 데려올 수 있지만 처음엔 사기가 조금 낮고(-2), 다른 구단이 먼저 움직일 수도 있습니다.`,
    comments: (c) => [
      { text: `OVR ${c.ovr}인데 이적료 칸에 0이 찍혀 있음. 두 번 새로고침했다` },
      { text: 'ㄴ 계약금은 안 보이냐 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-fr-2',
    headline: (c) => `${c.from} 라커에서 ${c.player} 이름표가 떼어졌다`,
    body: (c) =>
      `양쪽이 계약서를 접으면서 ${josa(c.player, '은/는')} FA가 됐습니다. 이적료 없이 계약금 €${c.bonusM}M이면 되지만, 새 팀에서 처음엔 사기가 낮은 채(-2) 시작합니다. 먼저 연락한 구단이 데려갑니다.`,
    comments: (c) => [{ text: `지금 ${c.player} 휴대폰 부재중 전화 몇 통일지 궁금하다. 우리 번호도 있어야 하는데` }],
  },
  {
    id: 'ss-fr-3',
    headline: (c) => `이적료 €0, 계약금 €${c.bonusM}M… 시장에 나온 ${c.player}`,
    body: (c) =>
      `${c.from}에서 뛰던 OVR ${c.ovr}의 ${POSITION_WORD[c.position]}입니다. 계약이 끝나 이적료는 들지 않습니다. 다만 처음엔 사기가 조금 낮고(-2), 망설이는 사이 다른 구단이 먼저 데려갈 수 있습니다.`,
    comments: (c) => [
      { text: `€${c.bonusM}M 있냐 우리? 매점 콜라값 올린 거 여기 쓰자` },
      { text: 'ㄴ 콜라 몇 잔을 팔아야 하는지 계산하다 포기함', isReply: true },
    ],
  },
  {
    id: 'ss-fr-4',
    headline: (c) => `소문대로였다… ${c.player}, ${c.from} 떠나 FA`,
    body: (c) =>
      `계약 해지 이야기가 돌던 ${josa(c.player, '이/가')} 결국 자유의 몸이 됐습니다. 필요한 돈은 계약금 €${c.bonusM}M뿐입니다. 데려오면 처음엔 사기가 조금 낮고(-2), 경쟁 구단이 먼저 손을 쓸 수도 있습니다.`,
    comments: () => [{ text: '지난번 기사 보고 설마 했는데 진짜네. 기자 이름 외워둔다' }],
  },
  {
    id: 'ss-fr-5',
    headline: (c) => `[오피셜] OVR ${c.ovr} ${POSITION_WORD[c.position]}, ${c.player} 계약 해지`,
    body: (c) =>
      `${josa(c.from, '이/가')} 짧은 공지로 결별을 알렸습니다. ${josa(c.player, '은/는')} 이적료 없이 계약금 €${c.bonusM}M에 영입할 수 있고, 처음엔 사기가 -2로 조금 낮습니다. 다른 구단도 같은 공지를 읽었습니다.`,
    comments: (c) => [{ text: `${c.from} 공지 세 줄이더라. 나는 헬스장 탈퇴 문자도 그것보단 길게 받았다` }],
  },
  {
    id: 'ss-fr-6',
    headline: (c) => `${c.player}, 오늘부터 소속 구단 없음`,
    body: (c) =>
      `${josa(c.from, '와/과')} 맺은 계약이 끝났습니다. 이적료는 없고 부르는 값은 계약금 €${c.bonusM}M입니다. 다른 구단이 먼저 데려갈 수도 있고, 새 팀에서 처음엔 사기가 조금 낮습니다(-2).`,
    comments: (c) => [
      { text: `${c.from} 홈페이지 선수 명단에서 ${c.player} 빠졌네. 이 정도면 우리한테 보내는 신호다` },
      { text: 'ㄴ 신호는 모든 구단이 다 받았다', isReply: true },
    ],
  },
  {
    id: 'ss-fr-7',
    headline: (c) => `계약서를 접었다, ${josa(c.from, '와/과')} ${c.player}의 이별`,
    body: (c) =>
      `FA 명단 맨 위에 ${josa(c.player, '이/가')} 올랐습니다(OVR ${c.ovr}). 이적료는 없고 계약금은 €${c.bonusM}M입니다. 새 라커룸에 익숙해질 때까지 사기가 조금 낮고(-2), 다른 구단과의 경쟁도 생각해야 합니다.`,
    comments: () => [{ text: '우리 FA 영입 횟수 남아 있지? 남아 있다고 해줘라' }],
  },
  {
    id: 'ss-fr-8',
    headline: (c) => `어제까지 ${c.from}, 오늘은 FA… ${c.player}`,
    body: (c) =>
      `이적료 없이 만날 수 있는 OVR ${c.ovr}의 선수입니다. 계약금 €${c.bonusM}M을 준비한 구단이면 누구나 데려갈 수 있습니다. ${josa(c.player, '은/는')} 처음엔 사기가 조금 낮은 상태(-2)로 합류합니다.`,
    comments: (c) => [
      { text: `중고 거래 앱에 ${c.player} 검색해 봤다. 아직 없음` },
      { text: 'ㄴ 직거래는 공항에서 하나요 ㅋㅋㅋ', isReply: true },
    ],
  },
];

/** v13.1.0 board posts about the released star */
export const FA_RELEASED_POSTS: ReadonlyArray<SidePost<FaReleasedContext>> = [
  {
    id: 'ss-frp-1',
    title: (c) => `${c.player} FA 떴다!! 자는 사람 깨워라`,
    body: (c) => `이적료 0원에 계약금 €${c.bonusM}M. OVR ${c.ovr}짜리가 이 값에 나오는 거 자주 안 온다. 며칠 고민하다가 다른 팀 유니폼 입은 사진 보고 이불 차지 말고`,
    comments: () => [{ text: '구단 대표번호 통화 중이던데 설마 그 전화인가' }],
  },
  {
    id: 'ss-frp-2',
    title: (c) => `${c.from}에서 나온 ${c.player}, 우리 팀에 오면 어디 서냐`,
    body: (c) => `포지션은 ${POSITION_WORD[c.position]}, OVR ${c.ovr}. 처음엔 사기가 좀 낮다던데 등번호 좋은 거 주고 몇 경기 뛰게 하면 풀리겠지. 계약금은 €${c.bonusM}M이라 함`,
    comments: () => [{ text: '벤치에 앉히려고 데려오는 거면 반대. 뛰게 할 거면 찬성' }],
  },
  {
    id: 'ss-frp-3',
    title: (c) => `계약금 €${c.bonusM}M vs 그냥 있는 선수로 간다`,
    body: (c) => `${c.player} 이야기임. 이적료가 없으니까 끌리긴 하는데 FA 영입 횟수도 아껴야 하잖아. 오늘 점심시간 내내 이거 고민하느라 밥이 식음`,
    comments: (c) => [{ text: `OVR ${c.ovr}인데 고민을 왜 하냐. 숟가락 놓고 바로 전화해` }],
  },
  {
    id: 'ss-frp-4',
    title: (c) => `[속보] ${c.player} 진짜로 ${c.from} 나갔네`,
    body: (c) => `루머 글에 "안 믿는다"고 댓글 단 사람인데 사과하러 왔다. 계약금 €${c.bonusM}M이면 데려올 수 있다니까 이번엔 나도 믿는다`,
    comments: () => [{ text: '사과 받는다. 원래 댓글도 지우지 말고 옆에 나란히 둬라' }],
  },
];

export interface FaRumourContext {
  player: string;
  position: Position;
  /** the club he is about to leave */
  from: string;
  ourClub: string;
  ovr: number;
  roundsLeft: number;
  releaseRound: number;
  bonusM: number;
  /** the settled reason of the break-up, e.g. "주전 기용 불만·수뇌부 갈등 끝 자유계약 결별" */
  reason?: string;
}

const overTactics = (c: FaRumourContext): boolean => c.reason?.includes('전술') === true;
const inDressingRoom = (c: FaRumourContext): boolean => c.reason?.includes('라커룸') === true;
const overMinutes = (c: FaRumourContext): boolean => c.reason?.includes('기용') === true;
/** a row with the manager himself, or a reason nobody wrote down */
const withManager = (c: FaRumourContext): boolean => !inDressingRoom(c) && !overMinutes(c);

/** v13.1.0 a big-club star is about to be let go. Entries are only ever added at the end. */
export const FA_RUMOUR_STORIES: ReadonlyArray<StoryArticle<FaRumourContext>> = [
  {
    id: 'ss-fm-1',
    headline: (c) => `[단독] ${c.from} ${c.player}, 팀을 떠난다`,
    body: (c) =>
      `계약금을 준비할 시간은 ${c.roundsLeft}라운드쯤입니다. 그 뒤 ${c.from} ${POSITION_WORD[c.position]} ${c.player}(OVR ${c.ovr})의 계약이 끝나고 FA로 나옵니다. 예상 금액은 €${c.bonusM}M입니다.`,
    comments: (c) => [
      { text: `달력 ${c.releaseRound}R에 동그라미 쳤다. 엄마가 누구 생일이냐고 물어봄` },
      { text: 'ㄴ 우리 팀 생일이라고 해라 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-fm-2',
    fits: overTactics,
    headline: (c) => `전술 때문에 틀어졌다… ${josa(c.from, '와/과')} ${c.player}`,
    body: (c) =>
      `감독의 전술을 두고 부딪친 ${c.player}(OVR ${c.ovr})${josaOf(c.player, '이/가')} 팀을 떠나기로 했습니다. ${c.roundsLeft}라운드쯤 뒤 FA가 되고, 계약금은 €${c.bonusM}M 안팎으로 보입니다.`,
    comments: (c) => [
      { text: `감독이랑 전술 얘기하다 짐 싸는 거면 우리 게시판 사람들은 전부 FA다` },
      { text: `ㄴ 우리는 계약금 €${c.bonusM}M 안 줘도 됨 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'ss-fm-3',
    fits: inDressingRoom,
    headline: (c) => `${c.from} 라커룸에서 큰소리, ${c.player} 계약 해지로 간다`,
    body: (c) =>
      `예상 계약금 €${c.bonusM}M인 OVR ${c.ovr}의 선수가 ${c.roundsLeft}라운드쯤 뒤 FA로 풀립니다. 라커룸 충돌 뒤 구단과 ${josa(c.player, '이/가')} 계약을 끝내는 데 합의했습니다.`,
    comments: (c) => [
      { text: `${c.from} 라커룸 방음 공사부터 해야겠다. 여기까지 다 들렸음` },
      { text: `아무튼 ${c.releaseRound}R까지 계약금 모아두면 되는 거지?` },
    ],
  },
  {
    id: 'ss-fm-4',
    fits: overMinutes,
    headline: (c) => `벤치가 싫었다, ${c.from} ${c.player} FA로 나온다`,
    body: (c) =>
      `출전 문제로 구단과 틀어진 ${josa(c.player, '이/가')} 계약을 정리합니다. ${c.roundsLeft}라운드쯤 뒤면 OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '을/를')} 이적료 없이, 계약금 €${c.bonusM}M 정도에 만날 수 있습니다.`,
    comments: (c) => [
      { text: `OVR ${josa(c.ovr, '을/를')} 벤치에 앉혀? 배부른 팀은 고민도 다르네` },
      { text: `우리 팀 오면 매주 뛴다고 플래카드 만들자. 글씨는 내가 씀` },
    ],
  },
  {
    id: 'ss-fm-5',
    headline: (c) => `${c.releaseRound}R에 나온다, FA 앞둔 ${c.from} ${c.player}`,
    body: (c) =>
      `${josa(c.from, '와/과')} ${josa(c.player, '이/가')} 갈라서기로 했습니다. 남은 시간은 ${c.roundsLeft}라운드쯤, 계약금은 €${c.bonusM}M으로 예상됩니다. OVR ${c.ovr}의 선수를 원하는 구단은 그때까지 돈을 마련해야 합니다.`,
    comments: (c) => [
      { text: `€${c.bonusM}M… 저금통 흔들어 보는 중. 소리는 큰데 전부 십 원짜리` },
      { text: 'ㄴ 나는 배달 앱 지웠다. 이 정도면 팬 맞지', isReply: true },
    ],
  },
  {
    id: 'ss-fm-6',
    fits: withManager,
    headline: (c) => `[단독] OVR ${c.ovr} ${POSITION_WORD[c.position]} ${c.player}, 곧 FA로`,
    body: (c) =>
      `${c.from} 감독과 크게 다툰 ${c.player}의 계약이 ${c.roundsLeft}라운드쯤 뒤 끝납니다. 그때부터는 이적료 없이 어느 팀과도 협상할 수 있고, 예상 계약금은 €${c.bonusM}M입니다.`,
    comments: (c) => [
      { text: `도서관에서 이 기사 보고 '와' 소리 냄. 맞은편 사람도 자기 폰 보더니 '와' 함` },
      { text: `${c.releaseRound}R까지 딴 데 돈 쓰지 마라. 매점 핫도그도 참아` },
    ],
  },
  {
    id: 'ss-fm-7',
    fits: withManager,
    headline: (c) => `${c.player}, ${c.from}에서 뛸 날이 얼마 안 남았다`,
    body: (c) =>
      `감독과의 싸움이 계약 해지로 번졌습니다. OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '이/가')} FA로 나오는 때는 ${c.roundsLeft}라운드쯤 뒤, 데려가려면 계약금 €${c.bonusM}M 정도가 필요합니다.`,
    comments: (c) => [
      { text: `${c.player} 우리 팀 유니폼 합성한 사진 만들어 놨다. 쓸 일이 생기면 좋겠네` },
      { text: 'ㄴ 등번호는 비워 놨지? 그건 선수가 고르게 해주자', isReply: true },
    ],
  },
  {
    id: 'ss-fm-8',
    headline: (c) => `화해는 없었다, ${c.from} ${c.player} 계약 해지 임박`,
    body: (c) =>
      `${josa(c.from, '은/는')} ${josa(c.player, '을/를')} 붙잡지 않기로 했습니다. ${c.roundsLeft}라운드쯤 지나면 FA 명단에 이름이 오릅니다. OVR ${c.ovr}, 예상 계약금 €${c.bonusM}M인 선수입니다.`,
    comments: (c) => [
      { text: `친구랑 싸워도 하루면 푸는데 저긴 계약을 찢네 ㄷㄷ` },
      { text: `${c.releaseRound}R 알람 맞췄다. 이름은 '${c.player} 데려오기'` },
    ],
  },
];

/** v13.1.0 board posts about the star who is about to be let go */
export const FA_RUMOUR_POSTS: ReadonlyArray<SidePost<FaRumourContext>> = [
  {
    id: 'ss-fmp-1',
    title: (c) => `${c.from} ${c.player} FA 나온다는데 우리 돈 얼마 있냐`,
    body: (c) =>
      `${c.releaseRound}R쯤 풀리고 계약금은 €${c.bonusM}M 정도라 함. 이적료가 없는 대신 줄 서는 팀이 많을 거 아니냐. ${c.roundsLeft}라운드 동안 지갑 닫고 살자`,
    comments: () => [
      { text: '나부터 닫았다. 오늘 점심 삼각김밥임' },
      { text: 'ㄴ 네 점심값이 구단으로 가지는 않아…', isReply: true },
    ],
  },
  {
    id: 'ss-fmp-2',
    fits: withManager,
    title: (c) => `감독이랑 싸우고 나온다는 ${c.player}, 데려와도 괜찮냐`,
    body: (c) =>
      `OVR ${josa(c.ovr, '이면/면')} 실력은 됐고 문제는 라커룸이지. 근데 룸메이트랑 안 싸워본 사람 있냐. 나는 데려오는 쪽에 한 표`,
    comments: () => [
      { text: '우리 감독님이면 밥 한 끼로 푼다. 이건 확실함' },
      { text: '반대. 라커룸 조용한 게 제일 비싼 거다' },
    ],
  },
  {
    id: 'ss-fmp-3',
    title: (c) => `[정리] ${c.player} FA 예고 세 줄 요약`,
    body: (c) =>
      `1. ${josa(c.from, '와/과')} 헤어짐. 2. ${c.releaseRound}R쯤 FA로 나옴. 3. 예상 계약금 €${c.bonusM}M, 이적료는 0원. 요약하는 동안 버스 한 정거장 지나쳤다`,
    comments: () => [{ text: '4. 글쓴이는 지금 걸어가는 중' }],
  },
  {
    id: 'ss-fmp-4',
    title: (c) => `${c.releaseRound}R까지 FA 영입 횟수 아끼자는 글`,
    body: (c) =>
      `지금 아무나 데려왔다가 ${c.player} 나올 때 한 자리도 없으면 잠이 오겠냐. OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '이/가')} 이적료 없이 나오는데 그 정도는 기다릴 수 있다`,
    comments: () => [
      { text: '동의. 감독님 이 글 링크 문 앞에 붙여놔도 되나' },
      { text: '기다리다가 다친 자리 못 메우면 그건 또 누가 책임지냐' },
    ],
  },
];

export interface MegaHintContext {
  /** the big club whose scouts came */
  buyer: string;
  club: string;
  player: string;
  position: Position;
  ovr: number;
  /** "19R 겨울" or "여름" */
  when: string;
  premiumPct: number;
  /** his contract ends this summer: the offer will be a cheap one, so no figure is promised */
  contractRunsOut: boolean;
}

const fullPrice = (c: MegaHintContext): boolean => !c.contractRunsOut;
const lastYear = (c: MegaHintContext): boolean => c.contractRunsOut;

/** v13.1.0 a big club watches our best player. Entries are only ever added at the end. */
export const MEGA_HINT_STORIES: ReadonlyArray<StoryArticle<MegaHintContext>> = [
  {
    id: 'ss-mh-1',
    fits: fullPrice,
    headline: (c) => `관중석에 앉은 ${c.buyer} 스카우트, 수첩엔 ${c.player}`,
    body: (c) =>
      `${josa(c.buyer, '이/가')} ${c.club}의 ${c.player}(OVR ${c.ovr})${josaOf(c.player, '을/를')} 보고 갔습니다. ${c.when} 이적시장에서 시장가보다 ${c.premiumPct}% 높은 제안이 올 수 있습니다.`,
    comments: (c) => [
      { text: `스카우트 옆자리에 앉았으면 ${c.player} 별로라고 계속 중얼거렸을 텐데` },
      { text: 'ㄴ 다음부터 그 줄은 우리가 전부 예매하자 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-mh-2',
    fits: fullPrice,
    headline: (c) => `시장가에 ${c.premiumPct}% 더… ${josa(c.buyer, '이/가')} ${josa(c.player, '을/를')} 본다`,
    body: (c) =>
      `큰 제안이 오는 때는 ${c.when} 이적시장이 될 수 있습니다. ${josa(c.buyer, '은/는')} OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '을/를')} 데려가려고 시장가보다 ${c.premiumPct}% 높은 값을 준비합니다.`,
    comments: (c) => [
      { text: `${c.premiumPct}% 더 준다고 하면 머리로는 팔고 가슴으로는 못 판다` },
      { text: '저쪽 스카우트 오면 기둥 뒤 자리로 안내해드려라' },
    ],
  },
  {
    id: 'ss-mh-3',
    fits: fullPrice,
    headline: (c) => `팔까 지킬까, ${josa(c.player, '을/를')} 찾는 ${c.buyer}`,
    body: (c) =>
      `${c.buyer} 스카우트가 경기장을 다녀갔습니다. ${c.player}(OVR ${c.ovr})에게 ${c.when} 이적시장에서 시장가보다 ${c.premiumPct}% 높은 제안이 들어올 수 있습니다. 팔지 지킬지는 구단이 정합니다.`,
    comments: (c) => [
      { text: `축구 모임에서 손 들어보라고 했다. '${c.player} 판다'는 아무도 안 들고 '물어본 사람 내보낸다'에 아홉 명` },
      { text: 'ㄴ 그래서 지금 혼자 있구나', isReply: true },
    ],
  },
  {
    id: 'ss-mh-4',
    fits: fullPrice,
    headline: (c) => `출입 명단에 적힌 이름, ${c.buyer} 스카우트`,
    body: (c) =>
      `목적은 ${c.player}(OVR ${c.ovr}) 한 명이었습니다. ${josa(c.club, '은/는')} ${c.when} 이적시장에서 시장가보다 ${c.premiumPct}% 높은 제안서를 받을 수 있습니다.`,
    comments: (c) => [
      { text: `${c.player} 오늘만 좀 못하지… 라고 생각한 내가 싫다` },
      { text: `${c.buyer} 돈 많은 건 알겠는데 주차비는 내고 갔냐` },
    ],
  },
  {
    id: 'ss-mh-5',
    fits: lastYear,
    headline: (c) => `계약 끝나가는 ${c.player}, ${josa(c.buyer, '이/가')} 먼저 움직였다`,
    body: (c) =>
      `${c.club} 경기장에 ${c.buyer} 스카우트가 왔습니다. ${c.when} 이적시장에서 ${c.player}(OVR ${c.ovr}) 영입을 제안할 수 있습니다. 계약이 1년도 안 남아 값은 깎일 수 있습니다.`,
    comments: () => [
      { text: '계약서 날짜부터 확인하고 온 게 티 난다. 준비성은 인정' },
      { text: '재계약 사진 찍을 거면 내 볼펜 써라. 잘 나온다' },
    ],
  },
  {
    id: 'ss-mh-6',
    fits: lastYear,
    headline: (c) => `${c.buyer} 스카우트의 계산, ${josa(c.player, '은/는')} 싸게 데려올 수 있다`,
    body: (c) =>
      `남은 계약이 1년도 안 되는 선수는 값이 깎입니다. ${c.when} 이적시장에서 ${josa(c.buyer, '이/가')} OVR ${c.ovr}의 ${josa(c.player, '을/를')} 원한다는 제안서를 ${c.club}에 보낼 수 있습니다.`,
    comments: (c) => [
      { text: `마감 할인 스티커 붙기 기다리는 마트 손님이네 ㅋㅋ ${c.player} 그 코너 아니다` },
      { text: 'ㄴ 근데 우리도 마트에서 그러잖아', isReply: true },
    ],
  },
  {
    id: 'ss-mh-7',
    fits: lastYear,
    headline: (c) => `${c.club}, ${c.player} 재계약을 서둘러야 하는 이유`,
    body: (c) =>
      `${c.buyer} 스카우트가 ${c.player}(OVR ${c.ovr})의 경기를 지켜봤습니다. ${c.when} 이적시장에서 제안이 올 수 있지만, 계약이 1년도 안 남아 제값을 받기 어렵습니다.`,
    comments: (c) => [
      { text: `${c.player} 집 앞에 재계약 서류 놓고 벨 누르고 튀자` },
      { text: '받을 수 있을 때 받는 것도 방법이긴 한데… 말하고 나니까 속이 쓰리다' },
    ],
  },
];

// ── 4) 전술 노출 ─────────────────────────────────────────────────────────

export interface TacticsExposureContext {
  club: string;
  /** "4-3-3" */
  formation: string;
  /** "점유율 축구" */
  tactic: string;
  /** matches in a row with exactly this setup; below 2 it was only used often lately */
  streak: number;
  /** number of this column in the season, 1 for the first; left out when nobody counted */
  nth?: number;
  /** the next opponent, when he is known */
  next?: string;
}

/** Two or three matches are no habit */
const onStreak = (c: TacticsExposureContext): boolean => c.streak >= 4;
/** Only the first column of a season may say that it has just begun */
const isFirstColumn = (c: TacticsExposureContext): boolean => (c.nth ?? 1) === 1;
const isLaterColumn = (c: TacticsExposureContext): boolean => (c.nth ?? 1) >= 2;
/** '두 번째' */
const nthColumn = (c: TacticsExposureContext): string => `${['첫', '두', '세', '네', '다섯', '여섯', '일곱'][(c.nth ?? 1) - 1] ?? c.nth} 번째`;

/** v13.1.0 the setup is fully read (danger). Entries are only ever added at the end. */
export const TACTICS_DANGER_STORIES: ReadonlyArray<StoryArticle<TacticsExposureContext>> = [
  {
    id: 'ss-td-1',
    headline: (c) => `${c.club} 상대법, 이제 벤치마다 한 장씩 있다`,
    body: (c) =>
      `그 종이에 적힌 말은 ${josa(c.formation, '과/와')} ${c.tactic}입니다. 자주 쓴 조합이라 대응법이 거의 정리됐습니다. 포메이션이나 전술 가운데 하나만 바꿔도 종이의 값은 떨어집니다.`,
    comments: () => [
      { text: '우리 전술 족보 도는 거 실화냐. 나도 한 부만 줘라' },
      { text: '대학 때 교수님 기출 그대로 내면 다 A 받던 거 생각나네' },
      { text: 'ㄴ 문제는 우리가 교수님 쪽이라는 거 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-td-2',
    fits: onStreak,
    headline: (c) => `${c.streak}경기 연속 ${c.formation}, 상대는 선발표를 안 봐도 안다`,
    body: (c) =>
      `${c.club}의 포메이션과 전술이 ${c.streak}경기째 같습니다. 상대 팀 전술 회의가 짧아질 만합니다. 한 번 다른 모습을 보여주면 회의는 다시 길어집니다.`,
    comments: () => [
      { text: '선발 발표 알림 껐다. 매번 똑같은 거 뜨는데 배터리 아깝다' },
      { text: '포메이션 그림 저장해 둔 거 하나로 계속 돌려 쓰는 중' },
      { text: 'ㄴ 구단 계정 담당자도 그럴 듯 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-td-3',
    headline: (c) => `답안지가 돌고 있다, ${c.club}의 ${c.tactic}`,
    body: (c) =>
      `시험 문제가 늘 같으면 답을 외우기도 쉽습니다. ${josa(c.club, '을/를')} 만나는 팀들은 ${c.formation}·${c.tactic}에 맞춘 수비를 준비해서 나옵니다. 강팀일수록 외우는 속도도 빠릅니다.`,
    comments: (c) => [
      { text: `상대 감독 인터뷰 볼 때마다 ${c.tactic} 얘기만 함. 우리도 좀 놀라게 해보자` },
      { text: '냉장고에 있는 걸로만 요리하지 말고 장을 좀 보자' },
      { text: 'ㄴ 배고프다. 근데 무슨 말인지는 알겠다', isReply: true },
    ],
  },
  {
    id: 'ss-td-4',
    fits: onStreak,
    headline: (c) => `${c.club}, ${c.streak}경기 내리 같은 옷을 입었다`,
    body: (c) =>
      `${c.formation}에 ${c.tactic}, ${c.streak}경기 동안 한 번도 벗지 않은 조합입니다. 상대 분석팀은 단추 위치까지 압니다. 포메이션이나 전술을 한 경기만 갈아입어도 부담이 줄어듭니다.`,
    comments: () => [
      { text: '나도 검은 티만 일곱 장이라 남들이 옷 한 벌인 줄 안다. 그 기분이다' },
      { text: '이기고 있으면 안 바꾸는 게 맞고 막히면 바꾸는 게 맞다. 지금은 막히기 직전' },
      { text: 'ㄴ 막히고 나서 바꾸면 늦음', isReply: true },
    ],
  },
  {
    id: 'ss-td-5',
    headline: (c) => `잘 통하던 ${c.tactic}, 이제는 상대도 잘 안다`,
    body: (c) =>
      `좋은 전술일수록 상대가 먼저 공부합니다. 요즘 ${josa(c.club, '과/와')} 붙는 팀의 회의는 ${c.formation} 그림으로 시작합니다. 배치만 살짝 틀어도 그 팀은 준비를 다시 해야 합니다.`,
    comments: (c) => [
      { text: `${c.formation} 말고 다른 숫자도 쓸 줄 아는 감독인 거 안다. 보여줘라` },
      { text: '퀴즈 프로에서 지난주 문제를 그대로 또 내는 느낌' },
      { text: 'ㄴ 정답 확인도 지난주 걸로 하자', isReply: true },
    ],
  },
  {
    id: 'ss-td-6',
    headline: (c) => `"그것만 막으면 된다" ${josa(c.club, '을/를')} 보는 상대의 계산`,
    body: (c) =>
      `한 전력분석관은 "${c.formation} 배치에서 나오는 ${c.tactic}, 준비할 건 그 하나"라고 말합니다. ${josa(c.club, '이/가')} 다른 조합을 섞어 쓰면 이 계산부터 어긋납니다.`,
    comments: () => [
      { text: '저 분석관 월급 우리가 올려주는 중이네' },
      { text: '훈련장에 드론 뜬 거 아니냐. 이렇게까지 다 안다고?' },
      { text: 'ㄴ 드론까지 띄울 필요가 없지. 중계만 봐도 아는데', isReply: true },
    ],
  },
  {
    id: 'ss-td-7',
    fits: onStreak,
    headline: (c) => `바꾸지 않은 ${c.streak}경기, ${c.club}에 켜진 경고등`,
    body: (c) =>
      `같은 ${josa(c.formation, '과/와')} 같은 ${josa(c.tactic, '이/가')} ${c.streak}경기째 나왔습니다. 이쯤 되면 상대 벤치는 전반 안에 맞춤 대응을 꺼냅니다. 선발표에 변화를 줄 때가 됐습니다.`,
    comments: (c) => [
      { text: `${c.streak}경기면 상대 감독 폰 배경화면이 우리 포메이션일 듯` },
      { text: '계기판에 불 들어왔는데 테이프로 가리고 달리는 아저씨 같다' },
      { text: 'ㄴ 우리 아버지 이야기를 왜 여기서 하냐', isReply: true },
    ],
  },
  {
    id: 'ss-td-8',
    headline: (c) => `영상 세 개면 충분하다, 상대가 ${josa(c.club, '을/를')} 준비하는 시간`,
    body: (c) =>
      `어느 경기를 틀어도 ${c.formation}·${c.tactic} 장면이 나오기 때문입니다. 준비가 빨라진 만큼 약점을 찌를 연습 시간은 늘었습니다. 전술이나 포메이션을 바꾸면 영상도 새로 찾아야 합니다.`,
    comments: () => [
      { text: '우리 경기 다시보기 조회수 절반은 상대 분석관일 거다' },
      { text: '감독님 제발 딱 한 번만 다르게. 져도 그건 욕 안 한다' },
      { text: 'ㄴ 지면 욕할 거면서 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-td-9',
    fits: (c) => onStreak(c) && c.next !== undefined,
    headline: (c) => `${c.next}의 숙제는 끝났다, 문제는 ${c.streak}경기째 ${c.formation}`,
    body: (c) =>
      `다음에 만날 ${josa(c.next!, '은/는')} ${josa(c.club, '이/가')} 무엇을 들고 나올지 고민할 필요가 없습니다. ${josa(c.tactic, '이/가')} ${c.streak}경기째 그대로이기 때문입니다. 포메이션이나 전술 하나만 바꿔 나가도 숙제는 처음부터 다시입니다.`,
    comments: (c) => [
      { text: `${c.next} 감독 오늘 일찍 퇴근했겠다. 우리가 보내 준 거다` },
      { text: 'ㄴ 퇴근길에 우리 선발 발표 뜨면 다시 출근하게 만들자', isReply: true },
      { text: '제발 이번 한 번만 다른 거. 연습 안 해 본 거 아니잖아' },
    ],
  },
  {
    id: 'ss-td-10',
    fits: isLaterColumn,
    headline: (c) => `경고가 벌써 ${nthColumn(c)}, ${c.club}의 ${josa(c.tactic, '은/는')} 다 읽혔다`,
    body: (c) =>
      `같은 이야기를 이번 시즌에 ${nthColumn(c)} 적습니다. 상대가 ${josa(c.formation, '과/와')} ${josa(c.tactic, '을/를')} 보고 준비를 끝낸 상태입니다. 둘 중 하나만 바꿔도 이 경고는 사라집니다.`,
    comments: () => [
      { text: '알람 다섯 번 울리는데 계속 끄고 자는 나를 보는 것 같다' },
      { text: 'ㄴ 그래서 지각했냐', isReply: true },
      { text: '감독님 방문 밑으로 이 기사 밀어 넣을 사람 구함' },
    ],
  },
  {
    id: 'ss-td-11',
    fits: onStreak,
    headline: (c) => `${c.streak}경기 동안 그대로인 ${c.club}, 상대는 막내까지 외웠다`,
    body: (c) =>
      `${c.formation}의 어느 쪽으로 공이 나가는지 이제 상대 팀에서 모르는 사람이 없습니다. 운영도 줄곧 ${c.tactic}였습니다. 큰 경기 전에 한 번은 다른 얼굴을 보여 줄 필요가 있습니다.`,
    comments: () => [
      { text: '막내 분석관 취업 잘했네. 첫 과제가 우리라니' },
      { text: 'ㄴ 우리 덕에 정규직 되겠다', isReply: true },
      { text: '나는 다 읽혀도 이기는 축구가 보고 싶은데 그건 욕심이냐' },
    ],
  },
];

/** v13.1.0 opponents start to read the setup (warning). Entries are only ever added at the end. */
export const TACTICS_WARNING_STORIES: ReadonlyArray<StoryArticle<TacticsExposureContext>> = [
  {
    id: 'ss-tw-1',
    fits: isFirstColumn,
    headline: (c) => `${c.club}의 ${c.formation}, 상대 눈에 익기 시작했다`,
    body: (c) =>
      `아직 급한 단계는 아닙니다. 다만 같은 조합을 자주 꺼내면서 상대가 ${c.tactic}의 첫 움직임을 기억하기 시작했습니다. 가끔 다른 배치를 섞어 두면 기억은 흐려집니다.`,
    comments: () => [
      { text: '지금이 딱 다른 거 하나 끼워 넣을 때다. 늦으면 숙제가 됨' },
      { text: '아직 노란불이잖아. 이 정도면 한두 경기 더 가도 된다' },
      { text: 'ㄴ 노란불에 밟는 사람이 꼭 딱지 떼더라', isReply: true },
    ],
  },
  {
    id: 'ss-tw-2',
    fits: onStreak,
    headline: (c) => `${c.streak}경기째 그대로, ${c.club} 전술판에 먼지가 앉는다`,
    body: (c) =>
      `${c.formation}의 자석 말이 ${c.streak}경기 동안 같은 자리에 붙어 있습니다. 손에 익은 만큼 상대 눈에도 익어 갑니다. 한 칸만 옮겨도 다른 팀처럼 보입니다.`,
    comments: () => [
      { text: '자석 말 떼면 벽지 색 다르게 남아 있을 듯 ㅋㅋ' },
      { text: '나도 사무실 화이트보드 석 달째 안 지움. 이해한다' },
      { text: 'ㄴ 네 화이트보드는 상대 팀이 안 보잖아', isReply: true },
    ],
  },
  {
    id: 'ss-tw-3',
    headline: (c) => `상대 전력분석 첫 줄에 적힌 말, ${c.tactic}`,
    body: (c) =>
      `${josa(c.club, '이/가')} ${onStreak(c) ? `${c.streak}경기째 쓰고 있는` : '요즘 가장 자주 쓰는'} 방식이라 그렇습니다. ${c.formation} 배치까지 함께 외우는 팀도 있습니다. 만만한 경기에서 다른 전술을 한 번 써 두면 첫 줄이 바뀝니다.`,
    comments: (c) => [
      { text: `${c.tactic} 좋아하는데 상대도 좋아하는 게 문제임. 막는 연습 하기 좋다고` },
      { text: '우리 팀 약점 검색하면 제일 위에 뜨는 글이 우리 게시판 글이더라' },
      { text: 'ㄴ 다들 입 좀 닫자. 나부터', isReply: true },
    ],
  },
  {
    id: 'ss-tw-4',
    headline: (c) => `편한 전술의 뒷면, ${c.club} ${josa(c.formation, '이/가')} 읽힌다`,
    body: (c) =>
      `선수들이 편하게 뛰는 조합은 상대도 편하게 준비합니다. ${josa(c.club, '은/는')} ${
        onStreak(c)
          ? `${c.streak}경기째 ${josa(c.formation, '과/와')} ${josa(c.tactic, '을/를')} 바꾸지 않았습니다`
          : `최근 경기에서 ${josa(c.formation, '과/와')} ${josa(c.tactic, '을/를')} 가장 자주 썼습니다`
      }. 선수를 돌려 쓰듯 전술도 한 번씩 돌려 쓰면 부담이 줄어듭니다.`,
    comments: () => [
      { text: '가위바위보에서 매번 주먹만 내는 거랑 같음. 나라도 보자기 낸다' },
      { text: '벤치 멤버만 바꾸지 말고 판도 한 번 바꿔보자' },
      { text: 'ㄴ 판 바꾸면 선수들이 먼저 헷갈릴 수도 있음', isReply: true },
    ],
  },
  {
    id: 'ss-tw-5',
    fits: onStreak,
    headline: (c) => `${c.club} 선발 포메이션 맞히기, 요즘은 너무 쉽다`,
    body: (c) =>
      `${c.streak}경기째 정답이 ${c.formation}입니다. 운영도 ${c.tactic} 그대로입니다. 팬이 맞히는 문제는 상대 감독도 맞힙니다.`,
    comments: (c) => [
      { text: `선발 맞히기 이벤트 ${c.streak}번 다 맞혔는데 상품이 매번 스티커임` },
      { text: 'ㄴ 그거 모으면 뭐 주냐', isReply: true },
      { text: 'ㄴ 더 큰 스티커', isReply: true },
    ],
  },
  {
    id: 'ss-tw-6',
    headline: (c) => `${c.club}의 두 번째 전술은 어디 있나`,
    body: (c) =>
      `${onStreak(c) ? `${c.streak}경기를 치르는 동안 꺼낸 조합은 ${c.formation}·${c.tactic} 하나` : `요즘 경기에서 꺼낸 조합은 대부분 ${c.formation}·${c.tactic}`}입니다. 나쁜 선택은 아니지만 상대 손에 자료가 쌓입니다. 다른 포메이션이나 전술을 한 번 꺼내면 그 자료는 금방 낡습니다.`,
    comments: () => [
      { text: '두 번째 전술 있다. 첫 번째 전술을 더 열심히 하는 거' },
      { text: '훈련장 다녀온 사람 말로는 다른 거 연습하긴 한다던데' },
      { text: 'ㄴ 그 말 믿고 기다린 게 몇 주째냐', isReply: true },
    ],
  },
  {
    id: 'ss-tw-7',
    fits: onStreak,
    headline: (c) => `같은 자리, 같은 움직임… ${c.club} ${c.streak}경기째`,
    body: (c) =>
      `${c.tactic}의 완성도는 올라가지만 상대의 준비도 같이 올라갑니다. ${c.streak}경기째 ${josa(c.formation, '을/를')} 고집한 ${c.club}, 여유 있는 경기에서 다른 카드를 시험해 볼 만합니다.`,
    comments: () => [
      { text: '완성도 올라가는 건 눈에 보인다. 패스 길이 자로 잰 것처럼 똑같음' },
      { text: '근데 상대도 자를 들고 나온다는 게 문제지' },
      { text: 'ㄴ 오늘 게시판 비유왕은 너다', isReply: true },
    ],
  },
  {
    id: 'ss-tw-8',
    headline: (c) => `쌓이는 영상, 줄어드는 비밀… ${c.club}의 ${c.tactic}`,
    body: (c) =>
      `${onStreak(c) ? `최근 ${c.streak}경기를 어디서 멈춰도 ${c.formation}·${c.tactic}입니다` : `최근 몇 경기에 ${c.formation}·${c.tactic} 장면이 몰려 있습니다`}. 덕분에 상대 분석팀만 편해졌습니다. 조합을 한두 번 바꾸면 쌓인 영상의 값이 내려갑니다.`,
    comments: (c) => [
      { text: `${c.formation} 장면만 모아도 휴대폰 용량이 꽉 찬다` },
      { text: '상대 분석팀 점심시간이 길어지고 있다는 뜻이지' },
      { text: 'ㄴ 우리 때문에 칼퇴하는 사람이 있다니 억울하네 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-tw-9',
    fits: (c) => onStreak(c) && c.next !== undefined,
    headline: (c) => `${c.next} 감독도 본다, ${c.club}의 ${c.formation}`,
    body: (c) =>
      `다음 상대 ${josa(c.next!, '이/가')} 볼 영상에는 같은 배치가 ${c.streak}경기 이어집니다. 포메이션이나 ${josa(c.tactic, '을/를')} 한 번 바꿔 두면 그 영상은 쓸모가 줄어듭니다.`,
    comments: (c) => [
      { text: `${c.next} 분석팀한테 옛날 영상만 보내 주고 싶다` },
      { text: 'ㄴ 주소 알면 나도 한 통 보탠다', isReply: true },
      { text: '다 알고 나와도 못 막으면 그만이긴 한데, 그 말 하고 진 적이 있다' },
    ],
  },
  {
    id: 'ss-tw-10',
    fits: onStreak,
    headline: (c) => `바뀐 건 상대뿐이었다, ${c.club} ${c.streak}경기째 ${c.formation}`,
    body: (c) =>
      `상대 이름이 바뀌는 동안 ${c.club}의 배치와 ${josa(c.tactic, '은/는')} 그대로였습니다. 상대가 풀 문제도 ${c.streak}경기째 같습니다. 한 경기만 문제를 바꿔도 시간을 벌 수 있습니다.`,
    comments: () => [
      { text: '중국집 가서 매번 짜장면만 시키는 우리 아버지랑 똑같네' },
      { text: 'ㄴ 사장님이 문 열리면 면부터 삶으신다', isReply: true },
      { text: '짜장면이 맛있는 건 인정. 근데 탕수육도 있다는 거 다들 알잖아' },
    ],
  },
  {
    id: 'ss-tw-11',
    fits: isLaterColumn,
    headline: (c) => `같은 걱정이 벌써 ${nthColumn(c)}, ${c.club}의 전술이 읽힌다`,
    body: (c) =>
      `${c.club}의 전술 노출을 다룬 칼럼은 이번 시즌 ${nthColumn(c)}입니다. 이번 주제는 ${josa(c.formation, '과/와')} ${c.tactic}입니다. 다음 경기에 다른 조합을 꺼내면 다음 칼럼은 미뤄집니다.`,
    comments: () => [
      { text: `기자님 원고료로 감독님 커피 한 잔 사 드려라. 만나서 얘기 좀 하시고` },
      { text: 'ㄴ 커피 말고 작전판을 선물해라. 빈 걸로', isReply: true },
      { text: '제목만 보고 지난 글인 줄 알고 넘길 뻔' },
    ],
  },
  {
    id: 'ss-tw-12',
    fits: (c) => c.streak < 2,
    headline: (c) => `가끔 바꿔도 돌아오는 곳은 ${c.formation}, ${c.club}의 버릇`,
    body: (c) =>
      `중간에 다른 조합을 섞었어도 최근 경기에서 가장 자주 나온 것은 ${c.formation}·${c.tactic}입니다. 상대는 자주 나온 문제부터 풉니다. 다른 조합을 한두 경기 더 쓰면 풀 순서가 바뀝니다.`,
    comments: () => [
      { text: '나도 새 신발 사 놓고 결국 신던 거 신고 나간다' },
      { text: 'ㄴ 그러다 비 오는 날 밑창 떨어짐', isReply: true },
      { text: '바꾼 경기도 괜찮았는데 왜 자꾸 돌아오냐. 정들었나' },
    ],
  },
  {
    id: 'ss-tw-13',
    headline: (c) => `${c.club}의 ${c.tactic}, 막는 연습부터 하는 팀이 생겼다`,
    body: (c) =>
      `${onStreak(c) ? `${c.streak}경기 내리` : '최근 들어 자주'} 나온 ${josa(c.formation, '이/가')} 상대 훈련장까지 건너갔습니다. ${josa(c.tactic, '을/를')} 흉내 낼 후보 선수를 세워 두고 막는 연습을 하는 식입니다. 다른 조합 하나면 그 연습은 헛일이 됩니다.`,
    comments: (c) => [
      { text: `저쪽 후보 선수가 ${c.tactic} 제일 잘하게 생겼네. 우리가 데려오자` },
      { text: 'ㄴ 적응 기간은 필요 없겠다', isReply: true },
      { text: '우리도 저쪽 거 흉내 내는 사람 있냐? 있으면 월급 올려 줘라' },
    ],
  },
  {
    id: 'ss-tw-14',
    fits: onStreak,
    headline: (c) => `${c.streak}경기를 버틴 ${c.formation}, 다음 카드가 필요한 때`,
    body: (c) =>
      `같은 조합으로 ${c.streak}경기를 치르면 선수들은 편해지고 상대는 빨라집니다. ${josa(c.club, '이/가')} ${josa(c.tactic, '을/를')} 버릴 이유는 없습니다. 순위 부담이 적은 상대를 만날 때 하루만 쉬게 해도 충분합니다.`,
    comments: () => [
      { text: '하루 쉬게 하자는 말이 왜 전술한테만 해당되냐. 나도 쉬고 싶다' },
      { text: 'ㄴ 너는 노출된 게 없잖아', isReply: true },
      { text: '바꾼 날 지면 이 칼럼 쓴 사람부터 찾아간다' },
    ],
  },
];

// ── 5) 관중석 ────────────────────────────────────────────────────────────

export interface TicketBoomContext {
  club: string;
  /** average share of filled home seats */
  pct: number;
  sellouts: number;
  /** sell-outs in the most recent home matches in a row */
  selloutStreak: number;
  /** expected gate money of the season */
  revenueM: number;
  /** the name fans come for: our top scorer, else the man of the match */
  star: string;
  remaining: number;
  /** Champions League home matches of ours still to come: the league is over, the gate money is not */
  uclAhead?: true;
  /** written in a Champions League week */
  inUcl?: true;
  season: number;
}

/** No home match is left, so every figure is final */
const gatesClosed = (c: TicketBoomContext): boolean => c.remaining === 0 && !c.uclAhead;
/** A number to boast with; one or two full houses only stand beside the average */
const manySellouts = (c: TicketBoomContext): boolean => c.sellouts >= 4;
const seatsFilled = (c: TicketBoomContext): string => `${c.pct}%${c.sellouts > 0 ? `, 매진은 ${c.sellouts}번` : ''}`;
/** The gate money, promised for the end of the season or already counted */
const gateMoney = (c: TicketBoomContext, way: 0 | 1 | 2 | 3 = 0): string => {
  if (gatesClosed(c)) return way % 2 === 0 ? `올 시즌 티켓 수익은 €${c.revenueM}M입니다.` : `티켓 수익은 €${c.revenueM}M으로 끝났습니다.`;
  return [
    `이대로면 시즌 뒤 티켓 수익 €${c.revenueM}M이 들어옵니다.`,
    `시즌이 끝나면 티켓 수익으로 €${c.revenueM}M을 받을 흐름입니다.`,
    `구단이 시즌 뒤 받을 티켓 수익은 €${c.revenueM}M으로 예상됩니다.`,
    `티켓 수익 예상치도 €${c.revenueM}M까지 왔습니다. 이 돈은 시즌이 끝나면 들어옵니다.`,
  ][way];
};

/** v13.1.0 the ground fills up. Entries are only ever added at the end. */
export const TICKET_BOOM_STORIES: ReadonlyArray<StoryArticle<TicketBoomContext>> = [
  {
    id: 'ss-tb-1',
    fits: manySellouts,
    headline: (c) => `매진 ${c.sellouts}번, ${c.club} 매표소가 일찍 문을 닫는다`,
    body: (c) => `표가 다 팔려 창구를 먼저 닫은 날이 ${c.sellouts}번 있었습니다. 홈 평균 관중률은 ${c.pct}%입니다. ${gateMoney(c, 2)}`,
    comments: () => [
      { text: '예매 창 대기 번호 8천 번대 받고 그냥 세수하고 옴' },
      { text: '취소표 노리는 사람 있으면 손. 새벽 두 시가 제일 잘 나온다' },
      { text: 'ㄴ 이걸 알려주면 어떡하냐 우리끼리만 알자', isReply: true },
    ],
  },
  {
    id: 'ss-tb-2',
    fits: (c) => c.pct >= 91,
    headline: (c) => `빈 의자가 드물다… ${c.club} 홈 관중률 ${c.pct}%`,
    body: (c) => `열 자리 가운데 아홉 자리 넘게 주인이 있었다는 뜻입니다${c.sellouts > 0 ? `(매진 ${c.sellouts}번)` : ''}. ${gateMoney(c)}`,
    comments: () => [
      { text: '옆자리 비면 가방 놓던 시절이 그립다. 요즘은 무릎에 안고 봄' },
      { text: '화장실 다녀오면 자리 찾는 데 5분 걸린다. 다 우리 팬이라 기분은 좋음' },
      { text: 'ㄴ 5분이면 골 하나는 놓쳤겠네 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-tb-3',
    headline: (c) => `${c.star} 보러 가는 길, ${c.club} 홈 관중률 ${c.pct}%`,
    body: (c) => `경기 날이면 경기장 앞에 ${c.star} 이름을 새긴 유니폼이 줄을 섭니다. ${gateMoney(c)} 홈 평균 관중률은 ${seatsFilled(c)}입니다.`,
    comments: (c) => [
      { text: `우리 줄에 앉은 사람 여섯 명 중 네 명이 ${c.star} 마킹이더라` },
      { text: '굿즈 매장 카드 단말기에서 연기 나는 줄' },
      { text: 'ㄴ 내 카드에서도 연기 난다 ㅠㅠ', isReply: true },
    ],
  },
  {
    id: 'ss-tb-4',
    fits: (c) => !gatesClosed(c),
    headline: (c) => `${c.club} 티켓 장부, 시즌 뒤 €${c.revenueM}M을 바라본다`,
    body: (c) =>
      `홈 평균 관중률은 ${seatsFilled(c)}입니다. 지금처럼 자리가 차면 시즌이 끝난 뒤 티켓 수익 €${c.revenueM}M이 구단에 들어옵니다.`,
    comments: (c) => [
      { text: `€${c.revenueM}M 중에 3만 원은 내 돈이다. 영입할 때 의견 좀 물어봐라` },
      { text: '부자 구단 되면 의자에 등받이 좀 달아주라' },
      { text: 'ㄴ 난 우산꽂이. 아니 컵홀더라도', isReply: true },
    ],
  },
  {
    id: 'ss-tb-5',
    fits: (c) => c.selloutStreak >= 2,
    headline: (c) => `홈 ${c.selloutStreak}경기 연속 만석, ${c.club} 표가 없다`,
    body: (c) =>
      `최근 홈 ${c.selloutStreak}경기 표가 모두 팔렸습니다. 시즌 전체로는 매진 ${c.sellouts}번, 평균 관중률 ${c.pct}%입니다. ${gateMoney(c, 1)}`,
    comments: () => [
      { text: '피시방에서 예매 성공했다. 사장님이랑 하이파이브 함' },
      { text: '시즌권 있는 친구한테 요즘 내가 밥을 산다' },
      { text: 'ㄴ 그 친구 이번 주에 바쁘다던데 나한테 넘긴대', isReply: true },
    ],
  },
  {
    id: 'ss-tb-6',
    headline: (c) => `${c.club} 홈경기 날엔 경기장 앞 가게도 바쁘다`,
    body: (c) => `관중석이 차면 골목도 붐빕니다. 올 시즌 홈 평균 관중률은 ${seatsFilled(c)}입니다. ${gateMoney(c, 3)}`,
    comments: () => [
      { text: '닭강정집 사장님이 우리 홈 일정표를 카운터에 붙여놨더라' },
      { text: '경기 끝나고 지하철 세 대 보냈다. 그래도 노래 부르면서 기다림' },
      { text: 'ㄴ 그 노래 음정 틀린 사람 너였냐 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-tb-7',
    fits: (c) => manySellouts(c) && !gatesClosed(c),
    headline: (c) => `표 있는 사람이 부럽다, 매진 ${c.sellouts}번의 ${c.club}`,
    body: (c) => `${gateMoney(c)} 홈구장은 올 시즌 평균 ${c.pct}%가 찼고, 남은 자리를 찾는 전화가 구단으로 걸려 옵니다.`,
    comments: () => [
      { text: '여자친구가 표 구했다길래 다음 생일까지 설거지하기로 함' },
      { text: '십 년 만에 연락 온 동창이 표 있냐고 물어보더라. 안부는 그다음에 물어봄' },
      { text: 'ㄴ 안부라도 물어봤으면 친한 사이다', isReply: true },
    ],
  },
  {
    id: 'ss-tb-8',
    fits: (c) => c.pct >= 90,
    headline: (c) => `자리가 모자란다는 말이 나온다, ${c.club} 평균 ${c.pct}%`,
    body: (c) => `평균 관중률 ${c.pct}%${manySellouts(c) ? `에 매진도 ${c.sellouts}번` : c.sellouts > 0 ? `(매진 ${c.sellouts}번)` : ''}, 경기마다 입장 줄이 길어집니다. ${gateMoney(c, 1)}`,
    comments: () => [
      { text: '입장 줄 서서 김밥 한 줄 다 먹음. 앞사람들은 그대로더라' },
      { text: '아들 처음 데려갔는데 사람 많은 거 보고 놀라서 내 손을 놓지를 않음' },
      { text: 'ㄴ 이제 평생 우리 팬이다. 축하한다', isReply: true },
    ],
  },
  {
    id: 'ss-tb-9',
    fits: (c) => c.pct >= 97,
    headline: (c) => `빈자리 찾기가 더 어렵다, ${c.club} 홈 평균 ${c.pct}%`,
    body: (c) => `${c.club} 홈경기에서 비어 있는 의자는 백 개 중에 세 개${c.pct >= 98 ? '도 안 됩니다' : '쯤입니다'}${c.sellouts > 0 ? `. 매진은 ${c.sellouts}번입니다` : ''}. ${gateMoney(c)}`,
    comments: () => [
      { text: '전광판 뒤쪽 시야 가리는 자리도 팔렸다. 거기 앉아본 사람만 아는 눈물' },
      { text: 'ㄴ 소리는 제일 잘 들린다. 나 거기 단골임', isReply: true },
      { text: '표 양도 글 올라오면 1분 안에 사라짐' },
    ],
  },
  {
    id: 'ss-tb-10',
    fits: gatesClosed,
    headline: (c) => `${c.club}, 관중률 ${c.pct}%로 ${c.inUcl ? '시즌' : '리그'} 홈경기를 마쳤다`,
    body: (c) => `한 시즌 동안 자리를 채운 팬들의 성적표입니다. 평균 관중률은 ${seatsFilled(c)}, 티켓 수익은 €${c.revenueM}M입니다.`,
    comments: () => [
      { text: '입장권 모아둔 봉투가 터졌다. 얼마어치인지는 안 셀란다' },
      { text: '관중석 청소하시는 분들이 제일 고생하셨지' },
      { text: 'ㄴ 내 해바라기씨 껍질은 내가 주웠다. 진짜로', isReply: true },
    ],
  },
  {
    id: 'ss-tb-11',
    fits: (c) => c.sellouts === 0 && c.pct >= 88 && !gatesClosed(c),
    headline: (c) => `${c.club} 홈 관중률 ${c.pct}%, 빈 의자가 얼마 안 남았다`,
    body: (c) => `${c.club} 홈구장의 평균 관중률이 ${c.pct}%까지 올라왔습니다. 킥오프 직전에 와서 자리를 고르던 시절은 지났습니다. ${gateMoney(c, 2)}`,
    comments: () => [
      { text: '한 자리만 더 채우자고 해서 고양이 이름으로 예매할 뻔' },
      { text: 'ㄴ 고양이도 마킹 유니폼 있으면 인정', isReply: true },
      { text: '아직 표 있을 때 가라. 나중에 나한테 부탁하지 말고' },
    ],
  },
  {
    id: 'ss-tb-12',
    headline: (c) => `홈 관중률 ${c.pct}%, ${c.club} 응원석에 새 얼굴이 늘었다`,
    body: (c) => `${gateMoney(c)} 홈 평균 관중률은 ${seatsFilled(c)}이고, 응원가 가사를 적은 종이는 입구에서 금방 동납니다.`,
    comments: () => [
      { text: '앞자리 꼬마가 가사 나보다 잘 외움. 나는 후렴만 큰 소리로 한다' },
      { text: '처음 온 사람은 북 바로 앞자리 피해라. 이틀 동안 귀에서 북소리 남' },
      { text: 'ㄴ 그 자리가 명당인데 뭘 모르네', isReply: true },
    ],
  },
];

export interface TicketSlumpContext {
  club: string;
  pct: number;
  /** the club's own deal drove the fans away */
  clubFault: boolean;
  remaining: number;
}

const tensEmpty = (c: TicketSlumpContext): string => ['한', '두', '세', '네', '다섯'][Math.min(4, Math.max(0, Math.round((100 - c.pct) / 10) - 1))];
const poorResults = (c: TicketSlumpContext): boolean => !c.clubFault;
const angryFans = (c: TicketSlumpContext): boolean => c.clubFault;

/** v13.1.0 empty seats at home. Entries are only ever added at the end. */
export const TICKET_SLUMP_STORIES: ReadonlyArray<StoryArticle<TicketSlumpContext>> = [
  {
    id: 'ss-ts-1',
    fits: poorResults,
    headline: (c) => `${c.club} 홈 관중률 ${c.pct}%, 의자 색이 보이기 시작했다`,
    body: (c) => `열 자리 가운데 ${tensEmpty(c)} 자리쯤은 비어 있는 셈입니다. 관중석을 다시 채우려면 홈에서 이기는 경기가 필요합니다.`,
    comments: () => [
      { text: '우리 구장 의자가 저 색이었구나. 처음 알았다' },
      { text: 'ㄴ 웃긴데 웃으면 안 될 것 같다', isReply: true },
    ],
  },
  {
    id: 'ss-ts-2',
    fits: poorResults,
    headline: (c) => `표는 남고 함성은 줄었다, 관중률 ${c.pct}%의 ${c.club}`,
    body: (c) => `${c.club} 매표소 앞 줄이 짧아졌습니다. 팬들이 기다리는 것은 할인 행사가 아니라 이기는 경기입니다.`,
    comments: () => [
      { text: '친구한테 공짜 표 준다고 했더니 그날 빨래해야 된대 ㅠㅠ' },
      { text: '그래도 갈 거다. 비 와도 가던 사람은 이런 걸로 안 끊음' },
    ],
  },
  {
    id: 'ss-ts-3',
    fits: poorResults,
    headline: (c) => `"다음에 갈게" 발길이 뜸해진 ${c.club} 홈구장`,
    body: (c) => `평균 관중률이 ${c.pct}%까지 내려왔습니다. 팬들이 바라는 건 복잡하지 않습니다. 이긴 경기를 보고 집에 가는 것입니다.`,
    comments: () => [
      { text: '매점 줄이 없어서 핫도그를 전반에만 두 개 먹었다. 좋은 일이 아님' },
      { text: '두 번만 이겨 봐라. 같이 갈 사람 구하는 글이 다시 올라온다' },
    ],
  },
  {
    id: 'ss-ts-4',
    fits: poorResults,
    headline: (c) => `빈 줄이 늘어난 ${c.club} 관중석, 평균 ${c.pct}%`,
    body: () => `경기 중에 선수들이 서로 부르는 소리가 위층까지 들립니다. 떠난 발길을 돌리는 방법은 하나, 안방에서 이기는 것입니다.`,
    comments: () => [
      { text: '응원단장 목소리 쉰 거 다 들리더라. 저 사람만은 이기게 해주자' },
      { text: 'ㄴ 나 그 옆자리다. 둘이서 노래 불렀다', isReply: true },
    ],
  },
  {
    id: 'ss-ts-5',
    fits: angryFans,
    headline: (c) => `팬들이 자리를 비웠다, ${c.club} 홈 관중률 ${c.pct}%`,
    body: () => `구단이 벌인 일에 팬들이 빈자리로 답했습니다. 마음을 돌리려면 사과문보다 이기는 경기가 먼저 필요합니다.`,
    comments: () => [
      { text: '시즌권 카드 서랍에 넣어뒀다. 구단이 정신 차리면 꺼낸다' },
      { text: '선수들이 무슨 죄냐. 욕은 사무실에 하고 경기장엔 가자' },
    ],
  },
  {
    id: 'ss-ts-6',
    fits: angryFans,
    headline: (c) => `빈자리가 항의문이다… ${c.club} 관중률 ${c.pct}%`,
    body: (c) => `${c.club} 홈구장에 사람이 줄었습니다. 구단이 벌인 일을 팬들이 아직 잊지 않았기 때문입니다. 다시 부르려면 이기는 경기가 필요합니다.`,
    comments: () => [
      { text: '현수막 문구 보고 구단 직원이 사진 찍어 가더라. 보고는 제대로 하겠지?' },
      { text: 'ㄴ 결재 올라가다가 어디서 멈출 듯', isReply: true },
    ],
  },
  {
    id: 'ss-ts-7',
    fits: angryFans,
    headline: () => `구단이 벌인 일, 청구서는 관중석에서 왔다`,
    body: (c) => `${c.club}의 홈 평균 관중률이 ${c.pct}%입니다. 구단이 벌인 일에 등을 돌린 팬이 늘었습니다. 이기는 경기를 내놓는 것이 첫 번째 사과입니다.`,
    comments: () => [
      { text: '유니폼 말고 그냥 회색 티 입고 갔다. 옆 사람도 회색이더라' },
      { text: '돈 몇 푼 벌려다가 표값으로 다 까먹네' },
    ],
  },
];

// ── 6) 득점 레이스 · 다른 팀의 어린 선수 ─────────────────────────────────

export interface TeamTopScorerContext {
  player: string;
  club: string;
  goals: number;
  assists: number;
  apps: number;
  rating: string;
  round: number;
  /** league rounds still to play; 0 after the last one */
  remaining: number;
  /** all league goals of our club */
  teamGoals?: number;
}

const COUNT_WORD: Readonly<Record<number, string>> = { 2: '두', 3: '세', 4: '네' };
/** 2, 3 or 4 when he scored about every second, third or fourth goal of the team */
const goalShare = (c: TeamTopScorerContext): number => (c.teamGoals && c.goals > 0 ? Math.round(c.teamGoals / c.goals) : 0);
/** his league goals after the last round when he keeps this pace */
const paceGoals = (c: TeamTopScorerContext): number => Math.round((c.goals / c.round) * (c.round + c.remaining));

/** v13.1.0 our top scorer. Entries are only ever added at the end. */
export const TEAM_TOP_SCORER_STORIES: ReadonlyArray<StoryArticle<TeamTopScorerContext>> = [
  {
    id: 'ss-gd-1',
    headline: (c) => `${c.club} 득점표 맨 윗줄, ${c.player} ${c.goals}골`,
    body: (c) =>
      `리그 ${c.apps}경기에 나와 ${goalAssistText(c.goals, c.assists)}, 평균 평점은 ${c.rating}입니다. 지금 선수단에서 ${c.player}보다 많이 넣은 선수는 없습니다.`,
    comments: (c) => [
      { text: `${c.player} 골 넣을 때마다 저금통에 천 원씩 넣는데 벌써 ${c.goals},000원임` },
      { text: 'ㄴ 시즌 끝나면 그걸로 저금통을 하나 더 사라', isReply: true },
    ],
  },
  {
    id: 'ss-gd-2',
    fits: (c) => goalShare(c) >= 2 && goalShare(c) <= 4,
    headline: (c) => `팀 골 ${c.teamGoals}개 가운데 ${c.goals}개… ${c.player}의 몫`,
    body: (c) =>
      `${c.club}의 골 ${COUNT_WORD[goalShare(c)]} 개에 하나꼴로 ${c.player}의 이름이 붙었습니다. ${c.apps}경기 평균 평점 ${c.rating}, 골이 필요한 날 팀이 누구를 보는지 알 수 있는 숫자입니다.`,
    comments: (c) => [
      { text: `${c.player} 쉬는 날엔 누가 넣냐. 이거 은근히 걱정해야 할 숫자다` },
      { text: 'ㄴ 쉬는 날을 안 만들면 된다 (감독 아님)', isReply: true },
    ],
  },
  {
    id: 'ss-gd-3',
    fits: (c) => c.goals * 2 >= c.apps && c.goals < c.apps,
    headline: (c) => `두 경기에 한 골은 넣는다, ${c.club}의 ${c.player}`,
    body: (c) =>
      `${josa(c.player, '이/가')} 뛴 ${c.apps}경기에서 나온 그의 골은 ${c.goals}개입니다. 두 경기를 보러 가면 한 번은 이름을 외치게 되는 셈입니다(평균 평점 ${c.rating}).`,
    comments: (c) => [
      { text: `그럼 홀수 경기만 직관 가면 되는 거냐? 나는 왜 맨날 ${c.player} 안 넣는 날만 가지` },
      { text: 'ㄴ 네가 안 가는 날 넣는 거네. 집에서 봐라 ㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-gd-4',
    fits: (c) => c.goals > c.apps,
    headline: (c) => `뛴 경기보다 넣은 골이 많다, ${c.player} ${c.goals}골`,
    body: (c) =>
      `${c.club} 유니폼을 입고 ${c.apps}경기, 골은 ${c.goals}개입니다. 평균 평점 ${c.rating}의 이 선수를 막을 방법을 찾느라 상대 벤치가 바쁩니다.`,
    comments: (c) => [
      { text: `${c.apps}경기 ${c.goals}골이면 게임에서도 난이도 올리라는 소리 듣는다` },
      { text: '득점 순위표 스크롤 안 해도 되는 게 이렇게 편한 거였나' },
    ],
  },
  {
    id: 'ss-gd-5',
    fits: (c) => c.assists >= 4,
    headline: (c) => `넣고, 넣게 해준다… ${c.player} ${c.goals}골 ${c.assists}도움`,
    body: (c) =>
      `득점 아니면 도움으로 ${c.player}의 이름이 적힌 ${c.club}의 골이 ${c.goals + c.assists}개입니다. 팀 내 득점 1위가 동료의 골까지 챙깁니다. 평균 평점 ${c.rating}에는 그 몫도 들어 있습니다.`,
    comments: (c) => [
      { text: `${c.player} 도움 ${c.assists}개 받은 선수들은 단체로 커피라도 사라` },
      { text: '욕심부려도 되는 날에 옆을 보더라. 그게 제일 좋음' },
    ],
  },
  {
    id: 'ss-gd-6',
    fits: (c) => c.goals >= 10 && c.goals < 15,
    headline: (c) => `두 자릿수에 올라선 ${c.player}, 리그 ${c.goals}골`,
    body: (c) =>
      `득점표에 적힌 숫자가 두 자리가 됐습니다. ${c.club}의 ${josa(c.player, '은/는')} ${c.apps}경기에서 ${josa(goalAssistText(c.goals, c.assists), '을/를')} 올렸고 평균 평점은 ${c.rating}입니다.`,
    comments: () => [
      { text: '손가락으로 세기 벅차서 발가락까지 빌리는 중 ㅋㅋ' },
      { text: '우리 팀에 두 자릿수 골잡이가 있으니까 점심 먹을 때 할 말이 많아짐' },
    ],
  },
  {
    id: 'ss-gd-7',
    fits: (c) => c.remaining >= 4 && c.remaining <= 22 && paceGoals(c) > c.goals,
    headline: (c) => `지금 속도면 ${paceGoals(c)}골, ${c.player}의 계산서`,
    body: (c) =>
      `${c.round}라운드까지 ${c.goals}골, 남은 리그 경기는 ${c.remaining}번입니다. ${c.club}의 ${josa(c.player, '이/가')} 이 속도를 지키면 시즌을 ${paceGoals(c)}골 안팎으로 마칩니다.`,
    comments: (c) => [
      { text: `${paceGoals(c)}골 넘으면 머리 염색한다. 캡처해도 됨` },
      { text: 'ㄴ 캡처했다. 색은 우리가 고른다', isReply: true },
    ],
  },
  {
    id: 'ss-gd-8',
    fits: (c) => c.goals >= 15,
    headline: (c) => `${c.goals}골이면 골키퍼들도 외운다, ${c.club} ${c.player}`,
    body: (c) =>
      `이번 시즌 리그 ${c.apps}경기에서 골망을 ${c.goals}번 흔들었습니다. 평균 평점은 ${c.rating}입니다. 상대 팀 회의에서 가장 먼저 나오는 이름이 ${c.player}입니다.`,
    comments: (c) => [
      { text: `${c.goals}골 하이라이트 이어 붙였더니 러닝머신 30분이 그냥 지나감` },
      { text: '유니폼 뒤판이 닳도록 입고 다닌다. 이름 마지막 글자 떨어지기 직전' },
    ],
  },
  {
    id: 'ss-gd-9',
    fits: (c) => Number(c.rating) >= 7.5,
    headline: (c) => `골 말고도 잘한다… ${c.player} 평균 평점 ${c.rating}`,
    body: (c) =>
      `골만 세면 ${c.goals}개지만 평점까지 보면 이야기가 길어집니다. ${josa(c.player, '은/는')} ${c.club}에서 ${c.apps}경기 평균 ${josa(c.rating, '을/를')} 받았습니다.`,
    comments: (c) => [
      { text: `평점 앱 켜면 ${c.player}부터 찾는다. 손가락이 위치를 외움` },
      { text: '골 못 넣은 날도 뛰는 거 보면 욕을 못 하겠더라' },
    ],
  },
  {
    id: 'ss-gd-10',
    headline: (c) => `상대 수비가 등번호부터 찾는다, ${c.club} ${c.player}`,
    body: (c) =>
      `공이 ${c.player} 쪽으로 가면 관중석이 먼저 일어납니다. ${c.apps}경기 ${c.goals}골에 평균 평점 ${c.rating}, 지금 선수단에서 가장 많이 넣은 선수의 기록입니다.`,
    comments: (c) => [
      { text: `${c.player} 막으려고 두 명 붙으면 한 명은 노는 거잖아. 이게 산수다` },
      { text: '동네 풋살에서 저 등번호 달고 갔다가 두 골 먹힘. 번호는 죄가 없다' },
    ],
  },
  {
    id: 'ss-gd-11',
    fits: (c) => c.round < c.remaining,
    headline: (c) => `아직 절반도 안 왔는데 ${c.goals}골, ${c.player}`,
    body: (c) =>
      `리그는 ${c.round}라운드를 마쳤을 뿐입니다. ${c.club}의 ${josa(c.player, '은/는')} ${c.apps}경기 만에 ${c.goals}골을 채웠고, 평균 평점 ${josa(c.rating, '을/를')} 받고 있습니다.`,
    comments: (c) => [
      { text: `벌써 ${c.goals}골이라 시즌 목표를 다시 써야 함. 포스트잇 새로 삼` },
      { text: '포스트잇 말고 스케치북을 사라. 자리 모자란다' },
    ],
  },
  {
    id: 'ss-gd-12',
    fits: (c) => c.remaining === 0,
    headline: (c) => `${c.player}, 리그 ${c.goals}골로 마침표를 찍었다`,
    body: (c) =>
      `마지막 라운드까지 센 골은 ${c.goals}개입니다. ${c.club}에서 ${c.apps}경기를 뛰었고 평균 평점은 ${c.rating}입니다. 지금 선수단에서 이보다 많이 넣은 선수는 없습니다.`,
    comments: (c) => [
      { text: `${c.goals}골 전부 어디서 봤는지 기억난다. 한 골은 화장실에서 들었다` },
      { text: 'ㄴ 다음부터 0 - 0이면 네가 화장실 좀 가라', isReply: true },
    ],
  },
];

export interface YouthElsewhereContext {
  player: string;
  club: string;
  age: number;
  ovr: number;
  position: Position;
  comp: 'league' | 'ucl';
  round: number;
  /** a club strong enough that a place in it is hard to win */
  bigClub: boolean;
  /** his numbers for this club in `comp` this season, when he has played */
  apps?: number;
  goals?: number;
  assists?: number;
  rating?: string;
  /** an earlier season has introduced him already */
  told?: true;
  /** he joined the club in this window: nobody's face yet */
  isNew?: true;
  /** he changed clubs during this season: the numbers leave out what he did before */
  moved?: true;
  /** the next opponent of his club, when he is known */
  next?: string;
}

/** Nobody defends against a centre-back: who meets this player depends on where he plays */
const whoFaces = (c: YouthElsewhereContext): string =>
  c.position === 'GK'
    ? `${c.player} 앞에서 슛을 하는 공격수들은`
    : c.position === 'DF'
      ? `${josa(c.player, '을/를')} 상대하는 공격수들은`
      : `${josa(c.player, '을/를')} 만나는 수비진은`;
/** OVR 85 and over is a name everybody knows, whatever his age */
const isKnownStar = (c: YouthElsewhereContext): boolean => c.ovr >= 85;
const stageOf = (c: YouthElsewhereContext): string =>
  c.moved ? (c.comp === 'ucl' ? '이적 뒤 챔피언스리그' : '이적 뒤') : c.comp === 'ucl' ? '이번 챔피언스리그' : '이번 시즌';
const played = (c: YouthElsewhereContext, atLeast: number): boolean => (c.apps ?? 0) >= atLeast;

/** v13.1.0 a young player of another club. Entries are only ever added at the end. */
export const YOUTH_ELSEWHERE_STORIES: ReadonlyArray<StoryArticle<YouthElsewhereContext>> = [
  {
    id: 'ss-yt-1',
    fits: (c) => !isKnownStar(c) && !c.told,
    headline: (c) => `이름을 미리 외워 둘 만하다, ${c.club} ${c.player}`,
    body: (c) =>
      `${c.club}의 ${POSITION_WORD[c.position]} ${josa(c.player, '은/는')} ${c.age}세, OVR은 ${c.ovr}입니다. 이 나이에 이 숫자면 경기 전날 명단에서 한 번 더 찾아보게 됩니다.`,
    comments: (c) => [
      { text: `${c.player}, 메모장에 적어놨다. 다음 경기부터 챙겨 본다` },
      { text: '나중에 유명해지면 "나는 그때부터 봤다"고 할 거임. 증거로 이 댓글 남김' },
    ],
  },
  {
    id: 'ss-yt-2',
    fits: (c) => played(c, 3) && (c.goals ?? 0) >= 3,
    headline: (c) => `${c.age}살이 벌써 ${c.goals}골… ${c.club}의 ${c.player}`,
    body: (c) =>
      `${stageOf(c)} ${c.apps}경기 기록이 ${goalAssistText(c.goals ?? 0, c.assists ?? 0)}입니다. ${c.club} 골 세리머니 사진에 ${c.age}세 ${c.player}의 얼굴이 자주 보입니다.`,
    comments: (c) => [
      { text: `${c.age}살 때 나는 조기축구에서 자책골 넣고 두 달 안 나갔는데` },
      { text: 'ㄴ 두 달이나? 나는 아직도 안 나감', isReply: true },
    ],
  },
  {
    id: 'ss-yt-3',
    fits: (c) => played(c, 3) && Number(c.rating) >= 7.2,
    headline: (c) => `평점 ${c.rating}의 ${c.age}살, ${c.club} ${c.player}`,
    body: (c) =>
      `${stageOf(c)} ${c.apps}경기를 뛴 ${c.player}의 평균 평점이 ${c.rating}입니다. 나이를 가리고 숫자만 보면 ${c.club}의 고참으로 착각할 만합니다.`,
    comments: (c) => [
      { text: `평점 ${c.rating}짜리 ${c.age}살이 옆 팀에 있다는 게 살짝 짜증 남` },
      { text: '저 나이에 저렇게 하려면 뭘 먹고 자라야 되냐. 진지하게 식단 공개 좀' },
    ],
  },
  {
    id: 'ss-yt-4',
    fits: (c) => c.age <= 19 && played(c, 2),
    headline: (c) => `아직 10대, ${c.club} 1군에서 뛰는 ${c.player}`,
    body: (c) =>
      `${josa(c.player, '은/는')} ${c.age}세입니다. ${stageOf(c)} 벌써 ${c.apps}경기에 나왔고, OVR ${josa(c.ovr, '은/는')} 형들과 나란히 서도 어색하지 않은 숫자입니다.`,
    comments: () => [
      { text: '10대가 1군에서 뛰는데 우리 집 10대는 아직 자고 있다' },
      { text: 'ㄴ 깨우지 마라. 키는 잘 때 큰다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-5',
    fits: (c) => c.position === 'GK' && played(c, 3),
    headline: (c) => `골문을 맡은 ${c.age}살, ${c.club} ${c.player}`,
    body: (c) =>
      `골키퍼는 서른이 넘어야 는다는 말이 있습니다. ${josa(c.player, '은/는')} ${c.age}세에 ${stageOf(c)} ${c.apps}경기를 맡았고, OVR은 벌써 ${c.ovr}입니다.`,
    comments: (c) => [
      { text: `${c.age}살이면 앞에 선 수비수가 거의 다 형일 텐데 "나가!" 할 때 존댓말 쓰냐` },
      { text: '골키퍼는 오래 뛰니까 앞으로 15년은 저 얼굴 봐야 한다는 거네' },
    ],
  },
  {
    id: 'ss-yt-6',
    fits: (c) => c.position === 'DF' && played(c, 3),
    headline: (c) => `형들 대신 뒷문을 잠근다, ${c.club} ${c.age}세 ${c.player}`,
    body: (c) =>
      `수비수 자리는 어린 선수에게 잘 안 돌아가는 자리입니다. 그런데 ${josa(c.player, '은/는')} ${stageOf(c)} ${c.apps}경기에 나왔습니다. ${c.age}세, OVR ${c.ovr}인 선수입니다.`,
    comments: () => [
      { text: '어린 수비수는 실수해도 다음 날 멀쩡히 훈련 나오는 게 제일 부럽다' },
      { text: '나는 저 나이에 피구 할 때 맨 뒤에 숨어 있었다' },
    ],
  },
  {
    id: 'ss-yt-7',
    fits: (c) => c.bigClub && !isKnownStar(c) && !c.isNew && played(c, 2),
    headline: (c) => `스타가 많은 ${c.club}, 그 사이의 ${c.age}살 ${c.player}`,
    body: (c) =>
      `이름값으로 자리가 정해지는 팀에서 ${josa(c.player, '이/가')} ${stageOf(c)} ${c.apps}경기를 뛰었습니다. ${c.age}세에 OVR ${c.ovr}, 벤치에 오래 앉혀 두기 아까운 ${josa(POSITION_WORD[c.position], '이라/라')} 부를 만합니다.`,
    comments: (c) => [
      { text: `${c.club} 벤치에 앉은 선수가 우리 동네 전체보다 잘함. 거기서 뛰는 ${c.age}살이면 뭐냐` },
      { text: 'ㄴ 우리 동네를 왜 거기에 비교해 ㅋㅋㅋ', isReply: true },
    ],
  },
  {
    id: 'ss-yt-8',
    fits: (c) => isKnownStar(c) && !c.isNew,
    headline: (c) => `${c.age}살인데 벌써 간판, ${c.club} ${c.player}`,
    body: (c) =>
      `OVR ${c.ovr}입니다. ${c.club} 포스터 한가운데에 서는 선수의 나이가 ${c.age}세입니다. ${whoFaces(c)} 나이보다 숫자를 먼저 봅니다.`,
    comments: (c) => [
      { text: `${c.player} 은퇴까지 15년 남았다고 생각하니까 상대 팀 팬으로서 막막하다` },
      { text: '생일 케이크에 초도 몇 개 안 꽂을 나이에 저러고 있네' },
    ],
  },
  {
    id: 'ss-yt-9',
    fits: (c) => isKnownStar(c) && !c.isNew && played(c, 3),
    headline: (c) => `유망주라고 부르면 실례, ${c.club} ${c.player}(${c.age}세)`,
    body: (c) =>
      `${stageOf(c)} ${c.apps}경기에 나와 평균 평점 ${josa(c.rating ?? '', '을/를')} 받았습니다. 나이는 ${c.age}세지만 ${c.club} 선발 명단에 먼저 적히는 이름, OVR ${c.ovr}의 ${c.player}입니다.`,
    comments: (c) => [
      { text: `${c.age}세에 OVR ${josa(c.ovr, '이면/면')} 유망주 게시판에서 졸업시켜야 됨` },
      { text: `쟤 유니폼 입은 초등학생 봤다. 몇 살 차이도 안 날 듯 ㅋㅋ` },
    ],
  },
  {
    id: 'ss-yt-10',
    fits: (c) => !isKnownStar(c) && c.comp === 'league' && played(c, 5) && (c.apps ?? 0) >= c.round * 0.8,
    headline: (c) => `쉬는 날이 없는 ${c.age}살, ${c.club}의 ${c.player}`,
    body: (c) =>
      `리그 ${c.round}라운드 가운데 ${c.apps}경기에 이름을 올렸습니다. ${c.age}세 ${josa(POSITION_WORD[c.position], '을/를')} 이렇게 자주 쓰는 팀은 많지 않습니다. ${c.player}의 OVR은 ${c.ovr}입니다.`,
    comments: (c) => [
      { text: `${c.apps}경기면 내가 저 나이에 학원 간 날보다 많다` },
      { text: 'ㄴ 너는 학원 앞 분식집만 갔잖아', isReply: true },
    ],
  },
  {
    id: 'ss-yt-11',
    fits: (c) => !c.told,
    headline: (c) => `${c.club}의 ${c.age}살 ${POSITION_WORD[c.position]}, 이름은 ${c.player}`,
    body: (c) =>
      `같은 나이 선수들이 벤치에서 순서를 기다릴 때 ${josa(c.player, '은/는')} 이미 OVR ${c.ovr}입니다. ${josa(c.club, '이/가')} 앞으로 몇 년은 걱정을 덜어도 되는 자리가 하나 있습니다.`,
    comments: (c) => [
      { text: `${c.player} 검색했더니 태어난 해가 내가 고3이던 해라서 폰 내려놓음` },
      { text: '우리 유스에도 저런 애 하나쯤 숨어 있겠지? 있다고 해줘' },
    ],
  },
  {
    id: 'ss-yt-12',
    fits: (c) => played(c, 3) && (c.assists ?? 0) >= 3,
    headline: (c) => `형들에게 골을 나눠 주는 ${c.age}살, ${c.player}`,
    body: (c) =>
      `${stageOf(c)} 도움이 ${c.assists}개입니다. ${c.club}의 ${POSITION_WORD[c.position]} ${josa(c.player, '은/는')} ${c.age}세, 선배들의 골 뒤에 자주 적히는 이름입니다.`,
    comments: (c) => [
      { text: `도움 ${c.assists}개면 형들이 밥은 확실히 사겠네` },
      { text: 'ㄴ 디저트까지 얻어먹어도 된다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-13',
    fits: (c) => c.age <= 20 && c.comp === 'league' && played(c, 4) && (c.apps ?? 0) >= c.round * 0.7,
    headline: (c) => `아직 ${c.age}살, 그래도 뛰는 시간은 고참… ${c.player}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 이번 시즌 ${c.age}세 ${josa(c.player, '을/를')} ${c.apps}경기에 내보냈습니다. 짐은 직접 들고 다닐 나이인데 OVR은 ${c.ovr}, 명단에서 빠지는 날이 드뭅니다.`,
    comments: () => [
      { text: `교체판에 저 번호 뜨는 걸 거의 못 봤다` },
      { text: 'ㄴ 번호판 드는 분도 까먹었을 듯', isReply: true },
    ],
  },
  {
    id: 'ss-yt-14',
    fits: (c) => c.comp === 'ucl' && !isKnownStar(c) && played(c, 4),
    headline: (c) => `챔피언스리그 중계에 자주 잡히는 ${c.age}살, ${c.player}`,
    body: (c) =>
      `이번 대회 ${c.apps}경기에 ${c.club} 유니폼을 입고 나왔습니다. ${c.age}세 선수에게 유럽 원정 가방을 맡기는 팀은 많지 않습니다. ${josa(c.player, '은/는')} 그 가방을 벌써 여러 번 쌌습니다.`,
    comments: () => [
      { text: '새벽 중계 보다가 쟤 나이 자막 보고 잠이 다 깸' },
      { text: '나는 저 나이에 여권도 없었다' },
    ],
  },
  {
    id: 'ss-yt-15',
    fits: (c) => c.position === 'MF' && played(c, 3),
    headline: (c) => `${c.club} 중원에 선 ${c.age}살, ${c.player}`,
    body: (c) =>
      `평균 평점 ${c.rating}, OVR ${c.ovr}의 미드필더가 ${stageOf(c)} ${c.apps}경기에 나왔습니다. ${c.age}세 ${josa(c.player, '이/가')} 경기장 한가운데 자리를 맡고 있습니다.`,
    comments: (c) => [
      { text: `중원은 사방에서 달려드는데 ${c.age}살이 거기 서 있네. 나는 회전문도 무섭다` },
      { text: 'ㄴ 회전문은 나도 한 바퀴 더 돈다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-16',
    headline: (c) => `케이크에 초 ${c.age}개, 명단엔 벌써 ${c.club} ${c.player}`,
    body: (c) =>
      `OVR ${c.ovr}의 ${josa(POSITION_WORD[c.position], '이/가')} 아직 ${c.age}세입니다. ${josa(c.club, '과/와')} 자주 만나는 팀의 팬이라면 ${josa(c.player, '이라/라')} 적힌 유니폼을 꽤 오래 보게 됩니다.`,
    comments: (c) => [
      { text: `${c.age}살 생일에 나는 편의점 계산대에 서 있었는데` },
      { text: 'ㄴ 바코드 찍는 속도는 네가 이긴다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-17',
    fits: (c) => c.position === 'FW' && !isKnownStar(c) && played(c, 4) && (c.goals ?? 0) >= 1 && (c.goals ?? 0) <= 4,
    headline: (c) => `골보다 나이에 먼저 놀란다, ${c.club} 공격수 ${c.player}`,
    body: (c) =>
      `${c.age}세입니다. ${stageOf(c)} ${c.apps}경기에서 ${josa(goalAssistText(c.goals ?? 0, c.assists ?? 0), '을/를')} 올렸습니다. ${c.player}의 OVR은 ${c.ovr}, 숫자를 채워 갈 시간은 넉넉합니다.`,
    comments: (c) => [
      { text: `${c.age}살이면 골대 앞에서 다리 풀려도 봐주는데 벌써 넣었네` },
      { text: '우리 상대로만 안 넣으면 귀엽게 봐줄 수 있다' },
    ],
  },
  {
    id: 'ss-yt-18',
    fits: (c) => c.isNew === true,
    headline: (c) => `새 유니폼을 입은 ${c.age}살, ${c.club}의 ${c.player}`,
    body: (c) =>
      `이번 이적시장에서 팀을 옮긴 ${POSITION_WORD[c.position]}입니다. ${c.age}세에 OVR ${c.ovr}, 새 동료들의 이름부터 외워야 합니다.${c.next ? ` ${c.club}의 다음 상대는 ${c.next}입니다.` : ''}`,
    comments: (c) => [
      { text: `첫 훈련 날 밥 먹을 때 옆자리 누가 앉아 줬는지가 궁금하다` },
      { text: 'ㄴ 전학 첫날 급식실 생각나네', isReply: true },
      { text: `${c.club} 유니폼이 벌써 어울리는 게 얄밉다` },
    ],
  },
  {
    id: 'ss-yt-19',
    fits: (c) => c.told === true,
    headline: (c) => `전에 소개했던 ${c.player}, 이제 ${c.age}살`,
    body: (c) =>
      `이 지면에 한 번 나왔던 ${c.club}의 ${POSITION_WORD[c.position]}입니다. 지금 OVR은 ${c.ovr}${
        played(c, 1) ? `, ${stageOf(c)} 기록은 ${c.apps}경기 평균 평점 ${c.rating}입니다` : '입니다'
      }. 소개말은 이제 필요 없습니다.`,
    comments: () => [
      { text: '이 기사 전에도 읽은 기분인데. 그때는 얘가 더 어렸지' },
      { text: '나는 그때랑 그대로인데 얘만 큰다' },
      { text: 'ㄴ 너도 옆으로는 컸잖아', isReply: true },
    ],
  },
  {
    id: 'ss-yt-20',
    fits: (c) => c.told === true && played(c, 3),
    headline: (c) => `기억나는 이름이다, ${c.club} ${c.player}(${c.age}세)`,
    body: (c) =>
      `예전에 이 코너에서 다룬 선수가 ${stageOf(c)} ${c.apps}경기를 뛰었습니다. 평균 평점은 ${c.rating}, OVR은 ${c.ovr}입니다. 이름 옆에 유망주라는 말을 붙이는 것도 얼마 남지 않았습니다.`,
    comments: (c) => [
      { text: `메모장 뒤져 보니 ${c.player} 적어 둔 게 진짜 있음. 나 좀 대단하다` },
      { text: 'ㄴ 같이 적은 나머지 아홉 명은 어디 갔냐', isReply: true },
    ],
  },
  {
    id: 'ss-yt-21',
    fits: (c) => played(c, 6),
    headline: (c) => `${c.apps}경기를 뛴 ${c.age}살, ${c.club} ${c.player}의 바쁜 달력`,
    body: (c) =>
      `${stageOf(c)} 출전이 ${c.apps}경기입니다. ${c.age}세 ${POSITION_WORD[c.position]}에게 이만한 경험은 훈련장에서는 얻을 수 없습니다. 평균 평점은 ${c.rating}, OVR은 ${c.ovr}입니다.`,
    comments: (c) => [
      { text: `${c.apps}경기면 양말만 몇 켤레를 신은 거냐` },
      { text: 'ㄴ 빨래하는 분한테 상 줘야 된다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-22',
    fits: (c) => isKnownStar(c) && !c.isNew,
    headline: (c) => `OVR ${c.ovr}, 서른까지 ${30 - c.age}년… ${c.club} ${c.player}`,
    body: (c) =>
      `숫자만 보면 한창때 선수인데 나이는 ${c.age}세입니다. ${josa(c.player, '이/가')} 서른이 되려면 ${30 - c.age}년이 남았습니다. ${josa(c.club, '과/와')} 같은 대회에서 뛰는 팀들에는 반갑지 않은 계산입니다.`,
    comments: (c) => [
      { text: `${30 - c.age}년이면 우리 집 전세를 몇 번 옮겨야 되냐` },
      { text: 'ㄴ 이사할 때마다 저 이름이 뉴스에 나온다고 생각해 봐라', isReply: true },
    ],
  },
  {
    id: 'ss-yt-23',
    fits: (c) => c.position === 'DF' && played(c, 3) && Number(c.rating) >= 7,
    headline: (c) => `${c.age}살 수비수의 평점 ${c.rating}, ${c.club} ${c.player}`,
    body: (c) =>
      `수비수는 잘하면 이름이 안 불리는 자리입니다. ${josa(c.player, '은/는')} ${stageOf(c)} ${c.apps}경기에서 평균 ${josa(c.rating ?? '', '을/를')} 받아 이름이 불렸습니다. ${c.age}세, OVR은 ${c.ovr}입니다.`,
    comments: () => [
      { text: '중계에서 이름 안 불리는 수비수가 제일 좋은 수비수라던데 뉴스에는 나오네' },
      { text: 'ㄴ 뉴스까지는 봐주자', isReply: true },
    ],
  },
  {
    id: 'ss-yt-24',
    fits: (c) => c.position === 'FW' && played(c, 5) && (c.goals ?? 0) >= 5,
    headline: (c) => `${c.club} 공격진의 ${c.age}살, ${c.player} ${c.goals}골`,
    body: (c) =>
      `${stageOf(c)} ${c.apps}경기에서 ${josa(goalAssistText(c.goals ?? 0, c.assists ?? 0), '을/를')} 올렸습니다. 상대 수비수들이 이름을 외우는 데 오래 걸리지 않았습니다. OVR은 ${c.ovr}입니다.`,
    comments: (c) => [
      { text: `${c.goals}골 넣는 ${c.age}살이면 용돈은 누가 누구한테 주는 거냐` },
      { text: 'ㄴ 세뱃돈은 그래도 받아야지', isReply: true },
    ],
  },
  {
    id: 'ss-yt-25',
    fits: (c) => c.position === 'MF' && played(c, 3) && Number(c.rating) >= 7,
    headline: (c) => `패스 받을 자리를 아는 ${c.age}살, ${c.club} ${c.player}`,
    body: (c) =>
      `미드필더 ${josa(c.player, '은/는')} ${c.age}세, OVR ${c.ovr}입니다. ${stageOf(c)} ${c.apps}경기에 나왔고 평균 평점은 ${c.rating}입니다. ${josa(c.club, '과/와')} 붙는 팀은 가운데에서 이 이름을 먼저 찾습니다.`,
    comments: () => [
      { text: '저 나이에 나는 급식 줄도 못 서서 매번 뒤로 밀렸는데' },
      { text: 'ㄴ 자리 잡는 것도 재능이다', isReply: true },
    ],
  },
  {
    id: 'ss-yt-26',
    fits: (c) => c.position === 'GK' && played(c, 3),
    headline: (c) => `장갑 낀 ${c.age}살, ${c.club} 골키퍼 ${c.player}`,
    body: (c) =>
      `골키퍼는 뒤에서 목소리로 수비를 움직이는 자리입니다. ${josa(c.player, '은/는')} ${c.age}세에 OVR ${josa(c.ovr, '을/를')} 찍었습니다. ${c.club} 골문은 당분간 주인을 새로 찾을 일이 없어 보입니다.`,
    comments: () => [
      { text: '골키퍼 하겠다는 조카 말리는 중이었는데 이 기사 보고 장갑 사 줬다' },
      { text: 'ㄴ 이제 거실 유리창이 걱정이네', isReply: true },
    ],
  },
  {
    id: 'ss-yt-27',
    fits: (c) => !isKnownStar(c) && c.next !== undefined,
    headline: (c) => `${c.next}도 준비해야 할 이름, ${c.club} ${c.age}살 ${c.player}`,
    body: (c) =>
      `${josa(c.club, '이/가')} 다음에 만나는 팀은 ${c.next}입니다. ${POSITION_WORD[c.position]} ${josa(c.player, '은/는')} ${c.age}세에 OVR ${c.ovr}, 명단에 있으면 한 번은 살펴봐야 하는 선수입니다.`,
    comments: (c) => [
      { text: `${c.next} 팬인데 이런 기사는 경기 끝나고 올려 주면 안 되냐` },
      { text: 'ㄴ 미리 알려 주는 건데 고마워해야지', isReply: true },
    ],
  },
  {
    id: 'ss-yt-28',
    headline: (c) => `${c.club} ${c.player}, 나이 칸에 적힌 숫자는 ${c.age}`,
    body: (c) =>
      `OVR ${c.ovr}까지 읽고 나면 나이를 다시 보게 됩니다. ${c.age}세 ${POSITION_WORD[c.position]}입니다.${
        played(c, 3) ? ` ${stageOf(c)} ${c.apps}경기에 나와 평균 평점 ${josa(c.rating ?? '', '을/를')} 받았습니다.` : ''
      } ${josa(c.club, '은/는')} 이 선수의 전성기를 서두르지 않고 기다릴 수 있습니다.`,
    comments: (c) => [
      { text: `오타인 줄 알고 ${c.club} 홈페이지까지 갔다 왔다. 진짜 ${c.age}살임` },
      { text: 'ㄴ 거기까지 간 정성으로 우리 유스도 좀 봐 줘라', isReply: true },
    ],
  },
];

/** v13.1.0 the board about a big club that watches our best player. Entries are only ever added at the end. */
export const MEGA_HINT_POSTS: ReadonlyArray<SidePost<MegaHintContext>> = [
  {
    id: 'ss-mq-1',
    title: (c) => `주차장에서 ${c.buyer} 출입증 단 사람 봤다`,
    body: (c) => `${c.player} 몸 푸는 것만 찍고 있던데. ${c.when} 시장 열리면 전화 오는 거 아니냐`,
    comments: () => [
      { text: '차 번호 적어놨지? 다음에 오면 만차라고 해' },
      { text: 'ㄴ 주차장이 넓은 게 처음으로 원망스럽다', isReply: true },
    ],
  },
  {
    id: 'ss-mq-2',
    fits: (c) => !c.contractRunsOut,
    title: (c) => `${c.player} 값에 ${c.premiumPct}% 얹어 준다면 판다 vs 안 판다`,
    body: (c) => `${josa(c.buyer, '이/가')} 보고 있다는 얘기 다들 들었지. 나는 지금 계산기랑 유니폼을 번갈아 보는 중`,
    comments: (c) => [
      { text: `안 판다. ${c.player} 이름 새긴 유니폼 아직 할부 남았다` },
      { text: '얹어 주는 돈으로 두 명 산다고 하면 나는 흔들린다. 미안하다' },
    ],
  },
  {
    id: 'ss-mq-3',
    title: (c) => `${c.buyer} 스카우트님께 드리는 글`,
    body: (c) => `${josa(c.player, '은/는')} 우리 응원가에만 반응합니다. ${c.when} 시장에서는 다른 선수를 찾아보시길 권합니다`,
    comments: () => [
      { text: '우리 경기장 잔디에서만 달릴 줄 안다고도 써라' },
      { text: 'ㄴ 그러면 잔디까지 떠 간다', isReply: true },
    ],
  },
  {
    id: 'ss-mq-4',
    title: () => `큰 구단이 우리 선수를 본다는 게 왜 이렇게 자랑스럽고 짜증 나냐`,
    body: (c) => `${josa(c.buyer, '이/가')} ${c.player}한테 관심 있다는데, 잘 키웠다는 말 같아서 웃다가 데려간다는 말 같아서 정색함`,
    comments: () => [{ text: '딸 결혼식 보는 아빠 표정으로 읽었다' }, { text: '웃다가 정색하는 거 지금 거울로 보는 중' }],
  },
  {
    id: 'ss-mq-5',
    fits: (c) => c.contractRunsOut,
    title: (c) => `${c.player} 재계약 도장 어디 있냐. 인주는 내가 사 간다`,
    body: (c) => `${josa(c.buyer, '이/가')} 계약 끝나 가는 거 알고 기웃거린다는데 ${c.when} 시장 전에 누가 좀 말려 줘`,
    comments: () => [
      { text: '도장 못 찾겠으면 지장이라도 찍자' },
      { text: 'ㄴ 단장실 서랍 맨 아래 칸 봐라. 원래 거기 있다', isReply: true },
    ],
  },
  {
    id: 'ss-mq-6',
    title: (c) => `${c.when} 시장 때까지 ${c.player} 얘기 금지하자`,
    body: (c) => `칭찬하면 ${josa(c.buyer, '이/가')} 듣는다. 앞으로 ${c.position === 'GK' || c.position === 'DF' ? '무실점으로 막아도' : '골 넣어도'} 다들 평범했다고 써라. 약속이다`,
    comments: (c) => [
      { text: `오늘 ${c.player} 평범했음. 아주 평범해서 눈을 뗄 수가 없었음` },
      { text: 'ㄴ 티 난다', isReply: true },
    ],
  },
];
