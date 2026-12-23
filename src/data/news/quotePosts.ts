import type { CommunityBoardTag } from '../../types/dynasty';
import type { StoryQuote } from '../../types/storyContext';
import { josa } from '../../utils/josa';

/** A post on the fan board about something our manager wrote or said */
export interface QuotePost {
  id: string;
  boardTag: CommunityBoardTag;
  fits?: (q: StoryQuote) => boolean;
  title: (q: StoryQuote) => string;
  body: (q: StoryQuote) => string;
  comments: (q: StoryQuote) => Array<{ text: string; isReply?: boolean }>;
  hotWeight?: number;
}

/** Lines of a thread in order; one that starts with 'ㄴ ' answers the line above it */
const talk = (...lines: string[]): Array<{ text: string; isReply?: boolean }> =>
  lines.map((text) => (text.startsWith('ㄴ ') ? { text, isReply: true } : { text }));

const from =
  (channel: StoryQuote['channel'], ...stances: Array<StoryQuote['stance']>) =>
  (q: StoryQuote): boolean =>
    q.channel === channel && stances.includes(q.stance);
/** a paper asked about one thing; a silent answer has a post of its own */
const asked =
  (topic: NonNullable<StoryQuote['topic']>) =>
  (q: StoryQuote): boolean =>
    q.channel === 'press' && q.topic === topic && q.stance !== 'silent';

/** v13.1.0 the board on what our manager said to a rival, an old pupil or a paper. Entries are only ever added at the end. */
export const QUOTE_POSTS: readonly QuotePost[] = [
  /* ------------------------------------------------------------------------------- to a rival manager */
  {
    id: 'qp-rival-1',
    fits: from('rival_manager', 'bold'),
    boardTag: '속보',
    hotWeight: 2,
    title: (q) => `${q.manager}, ${q.who}한테 이렇게 말했단다`,
    body: (q) => `"${q.quote}" 아침에 지하철에서 읽고 혼자 웃었다. 옆 사람도 내 화면을 같이 보고 있더라.`,
    comments: (q) =>
      talk(
        `옆 사람이 ${q.opp ?? '저쪽'} 팬이었으면 큰일 났다`,
        'ㄴ 내릴 때 보니까 우리 팀 열쇠고리 달고 있었음',
        '말은 시원하네. 이제 경기만 시원하면 된다',
      ),
  },
  {
    id: 'qp-rival-2',
    fits: from('rival_manager', 'bold'),
    boardTag: '갈드컵',
    title: () => `경기 전에 세게 말하는 거 찬성이냐 반대냐`,
    body: (q) => `"${q.quote}" 상대는 ${q.who}. 나는 찬성이다. 어차피 시끄러울 거면 우리도 한마디 하고 시끄러운 게 낫다.`,
    comments: () =>
      talk('반대. 저 문장이 캡처로 돌아다닐 날이 온다', 'ㄴ 이기면 우리가 돌리면 됨', `ㄴ 그러니까 그 '이기면'이 문제라고`, '표 사 놓은 사람은 찬성. 본전 뽑아야지'),
  },
  {
    id: 'qp-rival-3',
    fits: from('rival_manager', 'bold'),
    boardTag: '갈드컵',
    title: () => `감독 말투 따라 했다가 집에서 저녁 못 먹을 뻔`,
    body: (q) =>
      `설거지하라길래 "${q.quote}"라고 했더니 내 밥그릇이 사라졌음. 이 말은 ${q.who}한테만 해야 되는 거였다.`,
    comments: () => talk('상대를 잘못 골랐네', 'ㄴ 우리 집에서는 절대 못 이기는 상대다', '그래서 설거지는 했냐', 'ㄴ 두 번 했다'),
  },
  {
    id: 'qp-rival-4',
    fits: from('rival_manager', 'bold'),
    boardTag: '개념글',
    title: () => `이 문장 크게 뽑아서 냉장고에 붙였다`,
    body: (q) =>
      `"${q.quote}" 코팅까지 하려다가 참았음. 경기는 코팅이 안 되니까. 지금은 장보기 목록 옆에서 콩나물을 내려다보는 중이다.`,
    comments: (q) =>
      talk(
        '콩나물 사러 갈 때마다 비장해지겠네',
        'ㄴ 어제는 두부도 노려보면서 샀다',
        `${q.opp ?? '저쪽'} 팬인 룸메이트가 떼려고 하면 자석을 하나 더 써라`,
      ),
  },
  {
    id: 'qp-rival-5',
    fits: from('rival_manager', 'calm'),
    boardTag: '실시간',
    title: (q) => `${q.manager} 답장이 너무 점잖아서 세 번 읽었다`,
    body: (q) => `${q.who}한테 "${q.quote}"라고 보냈단다. 어디에 칼이 숨었나 찾는 중인데 나는 모르겠다. 찾은 사람은 댓글로.`,
    comments: () =>
      talk('세 번 읽고 못 찾았으면 없는 거다', 'ㄴ 그렇게 믿다가 당하는 게 상대 감독임', '나였으면 이모티콘 하나는 붙였다', 'ㄴ 그래서 네가 감독이 아닌 거다'),
  },
  {
    id: 'qp-rival-6',
    fits: from('rival_manager', 'calm'),
    boardTag: '갈드컵',
    title: () => `감독이 이렇게 얌전하면 팬들은 뭐로 흥분하냐`,
    body: (q) => `"${q.quote}" 이게 ${q.who}한테 보낸 말이라고? 나는 어젯밤에 문장을 열 개나 생각해 놨는데 하나도 못 쓰게 됐다.`,
    comments: () =>
      talk('그 열 개 여기다 풀어라', 'ㄴ 운영자가 지울 말들이라 안 됨', '감독은 얌전하고 팬은 시끄러운 게 맞는 분업이다'),
  },
  {
    id: 'qp-rival-7',
    fits: from('rival_manager', 'calm'),
    boardTag: '실시간',
    title: () => `국어 선생님한테 검사받고 보낸 문자 같다`,
    body: (q) =>
      `"${q.quote}" 맞춤법도 맞고 예의도 맞음. ${q.manager} 문자 보고 반성했다. 나는 알바 그만둘 때 사장님한테 '넵' 하나 보냈거든.`,
    comments: (q) =>
      talk('다음 알바 그만둘 때 쓰려고 저장한다', 'ㄴ 받는 사람 이름은 꼭 바꿔라', `저걸 받은 ${q.who}도 '넵' 말고는 쓸 말이 없었겠다`),
  },
  {
    id: 'qp-rival-8',
    fits: from('rival_manager', 'silent'),
    boardTag: '속보',
    title: (q) => `${q.who} 문자에 우리 감독 답장은 짧았다`,
    body: (q) => `"${q.quote}" 나는 상사 문자에 이렇게 짧게 답하면 다음 날 불려 간다. 감독쯤 되면 짧은 답도 작전이 되는구나.`,
    comments: () =>
      talk('집에서 해 봐라. 작전인지 전쟁인지 바로 알게 됨', 'ㄴ 해 봤다. 사흘째 배달 음식이다', '답장 짧은 쪽이 이기는 거다. 연애도 그랬다'),
  },
  {
    id: 'qp-rival-9',
    fits: from('rival_manager', 'silent'),
    boardTag: '갈드컵',
    title: () => `짧게 답한 게 이긴 거다 vs 할 말이 없던 거다`,
    body: (q) =>
      `${josa(q.who, '이/가')} 먼저 말을 걸었는데 답이 "${q.quote}" 이거 하나다. 나는 이긴 거라고 본다. 길게 쓴 문자에 짧은 답이 오는 것만큼 속 뒤집는 게 없거든.`,
    comments: () =>
      talk('저쪽 감독은 저걸 몇 번이나 다시 읽었을까', 'ㄴ 나는 벌써 네 번 읽었다', '할 말은 많은데 타자가 느리실 수도 있지'),
  },
  {
    id: 'qp-rival-10',
    fits: from('rival_manager', 'silent'),
    boardTag: '실시간',
    title: () => `감독 답장보다 기사가 더 길다`,
    body: (q) =>
      `${q.who}한테 뭐라고 했나 보려고 들어갔는데 "${q.quote}" 이게 다였음. 그걸로 기사 한 편을 만든 기자가 오늘의 선수다.`,
    comments: () => talk('답장을 세 번 읽었는데 읽을 때마다 뜻이 다르다', 'ㄴ 원래 짧은 글이 제일 어려운 거다', '감독이 말을 아끼니까 여기만 말이 많아지네'),
  },

  /* ------------------------------------------------------------------------------ to a former player */
  {
    id: 'qp-ex-1',
    fits: from('former_player', 'warm'),
    boardTag: '실시간',
    title: (q) => `떠난 ${q.who}한테 이런 말 해 주는 감독`,
    body: (q) => `"${q.quote}" 나는 이사한 날 옛 동네 친구들 번호부터 정리했는데. 지금 하나씩 다시 저장하는 중이다.`,
    comments: () => talk('그릇이 다르네', 'ㄴ 나는 종이컵이다', '이런 거 보면 남아 있는 선수들도 마음이 놓이지'),
  },
  {
    id: 'qp-ex-2',
    fits: from('former_player', 'warm'),
    boardTag: '실시간',
    title: (q) => `${q.who} 유니폼 버리려다가 다시 걸었다`,
    body: (q) => `"${q.quote}" 감독이 이랬다는 기사 보고 헌 옷 봉투에서 꺼냄. 옷걸이도 원목으로 바꿔 줬다.`,
    comments: () =>
      talk('또 버리고 싶어지면 나한테 보내라', 'ㄴ 택배비는 네가 내는 거다', '감독이 괜찮다는데 우리가 계속 삐져 있기도 그렇네'),
  },
  {
    id: 'qp-ex-3',
    fits: (q) => from('former_player', 'warm')(q) && q.opp !== undefined,
    boardTag: '갈드컵',
    title: () => `남의 팀 선수한테 이렇게 다정해도 되냐`,
    body: (q) => `${q.who}, 지금 ${q.opp} 선수다. "${q.quote}" 따뜻한 건 알겠는데 붙는 날까지 따뜻하면 곤란함.`,
    comments: () => talk('경기 날만 냉장고에 넣어 두자', 'ㄴ 감독을? 선수를?', '옛 제자 챙기는 것까지 뭐라 하지 말자. 보기 좋더라'),
  },
  {
    id: 'qp-ex-4',
    fits: from('former_player', 'warm'),
    boardTag: '개념글',
    title: () => `감독 문자 보고 옛날 담임 선생님한테 전화했다`,
    body: (q) =>
      `"${q.quote}" 읽다가 갑자기 생각나서. 선생님은 내 이름을 세 번 틀리셨다. ${josa(q.who, '은/는')} 제대로 불렸겠지.`,
    comments: () => talk('그래도 끊기 전에는 맞히셨냐', 'ㄴ 끝까지 형 이름으로 부르심', '오늘 게시판에서 제일 따뜻한데 제일 웃기네'),
  },
  {
    id: 'qp-ex-5',
    fits: from('former_player', 'edgy'),
    boardTag: '속보',
    title: (q) => `${q.who}한테 보낸 말, 온도 재 보니까 영하다`,
    body: (q) => `"${q.quote}" 유니폼만 갈아입은 줄 알았는데 사이도 갈아입었네. 양쪽 다 이해가 가서 더 재밌다.`,
    comments: () =>
      talk('둘이 같은 엘리베이터 타는 거 보고 싶다', 'ㄴ 버튼 누르는 소리만 나겠지', '만나면 악수는 할 거다. 손에 힘이 좀 들어가서 그렇지'),
  },
  {
    id: 'qp-ex-6',
    fits: from('former_player', 'edgy'),
    boardTag: '갈드컵',
    title: () => `나간 선수한테 저런 말까지 해야 되냐`,
    body: (q) => `"${q.quote}" 솔직히 속은 시원하다. 근데 ${q.who} 좋아하던 사람들은 지금 냉면 먹다 체한 얼굴임. 나 포함.`,
    comments: () => talk('나간 사람은 나간 사람이다', 'ㄴ 그 말 하면서 그 유니폼은 왜 입고 있냐', '체한 데는 매실차다. 감독님도 한 잔 드려라'),
  },
  {
    id: 'qp-ex-7',
    fits: from('former_player', 'edgy'),
    boardTag: '실시간',
    title: (q) => `${josa(q.who, '이/가')} 이 문자를 캡처해 놨으면 어떡하냐`,
    body: (q) => `"${q.quote}" 나라면 라커 문에 붙여 놓고 뛴다. 감독님, 남의 팀 선수 기운까지 챙겨 줄 필요는 없잖아요.`,
    comments: () =>
      talk('나는 저런 말 들으면 점심부터 거른다', 'ㄴ 그건 기운이 아니라 위염이다', '받은 사람보다 읽는 우리가 더 떨고 있네'),
  },

  /* ----------------------------------------------------------------------------------- to the papers */
  {
    id: 'qp-press-1',
    fits: asked('win_run'),
    boardTag: '실시간',
    title: () => `연승 얘기 물어봤더니 감독 답이 이거다`,
    body: (q) => `"${q.quote}" 이기고 있을 때는 무슨 말을 해도 멋있게 들린다. 라면 먹고 싶다고 했어도 캡처했을 듯.`,
    comments: () => talk('진 날에 똑같이 말하면 욕먹는다', 'ㄴ 그래서 말은 이긴 날 해야 됨', '라면 얘기도 듣고 싶다. 무슨 라면이냐'),
  },
  {
    id: 'qp-press-2',
    fits: (q) => asked('slump')(q) && (q.rank === undefined || q.rank > 4),
    boardTag: '실시간',
    title: () => `요즘 성적 물어본 기자한테 감독이 한 말`,
    body: (q) =>
      `"${q.quote}" 읽고 좀 괜찮아졌다가 순위표 보고 다시 안 괜찮아짐.${q.rank !== undefined ? ` ${q.rank}위.` : ''} 병원 대기실에서 읽기 좋은 글이다.`,
    comments: () => talk('순위표를 먼저 보고 인터뷰를 나중에 봐라', 'ㄴ 순서만 바꿨는데 살 것 같다', '말 열 마디보다 한 번 이기는 게 빠르긴 하지'),
  },
  {
    id: 'qp-press-3',
    fits: asked('window'),
    boardTag: '이적루머',
    title: () => `이적료 얘기에 감독이 한 말, 해석 좀 해 줘라`,
    body: (q) => `"${q.quote}" 잘한 거래라는 거냐 두고 보자는 거냐. 국어를 놓은 지 오래됐다. 웃어도 되는지만 알려 줘라.`,
    comments: () => talk('시즌 끝나고 다시 읽자. 저장해 놔라', 'ㄴ 그때 되면 다들 원래 알았다고 한다', '내 돈도 아닌데 왜 내가 계산기를 두드리고 있냐'),
  },
  {
    id: 'qp-press-4',
    fits: (q) => asked('rival_eve')(q) && q.opp !== undefined && !q.light,
    boardTag: '속보',
    title: (q) => `${q.opp} 얘기 나오니까 감독이 이렇게 답했다`,
    body: (q) => `"${q.quote}" ${q.who} 기자가 그다음 질문을 뭘로 했을지가 제일 궁금함. 나라면 일단 물부터 마셨다.`,
    comments: () => talk('나라면 점심 뭐 드셨냐고 물어봄', `ㄴ 그러면 기사 제목이 '감독, 제육볶음'이 된다`, '기자석에 앉아 있기만 해도 재밌었겠네'),
  },
  {
    id: 'qp-press-5',
    fits: asked('small_club'),
    boardTag: '개념글',
    title: () => `작은 구단이라는 말에 감독이 한 대답`,
    body: (q) =>
      `"${q.quote}" 내가 이 팀 응원한다고 하면 셋 중 하나는 어느 나라 팀이냐고 묻는다. 오늘부터 이 기사 링크로 대답함.`,
    comments: () => talk('링크 눌러 보는 사람은 없더라', 'ㄴ 그럼 유니폼을 입고 가라. 등 돌리면서', '작은 게 어때서. 표 구하기 쉽고 주차도 된다'),
  },
  {
    id: 'qp-press-6',
    fits: asked('youth'),
    boardTag: '실시간',
    title: () => `어린 선수 질문에 감독이 한 말, 우리 삼촌이랑 비교됨`,
    body: (q) => `"${q.quote}" 우리 삼촌은 명절에 성적만 물어봤는데. 이런 삼촌이면 나도 축구 했다. 발이 안 따라줘서 문제지.`,
    comments: () => talk('저 삼촌은 용돈을 출전 시간으로 준다', 'ㄴ 제일 비싼 용돈이네', '발 말고 마음만 따라가면 여기 게시판으로 온다'),
  },
  {
    id: 'qp-press-7',
    fits: asked('title'),
    boardTag: '갈드컵',
    hotWeight: 2,
    title: () => `우승 얘기 물어본 기자한테 돌아온 답`,
    body: (q) =>
      `"${q.quote}" 이거 하나로 우리 단톡방은 세 시간째 회의 중이다. 안건은 '지금 설레도 되는가'. 찬성 일곱, 반대 둘, 기권은 우리 아버지.`,
    comments: () => talk('아버지 기권 사유 좀', `ㄴ '겪어 봐서 안다'`, '설레는 건 공짜다. 대신 환불이 안 됨'),
  },
  {
    id: 'qp-press-8',
    fits: asked('knockout'),
    boardTag: '실시간',
    title: () => `토너먼트 얘기한 감독 말, 벽에 쓸까 고민 중`,
    body: (q) => `"${q.quote}" 전세라서 포스트잇으로 타협했다. 자꾸 떨어지길래 테이프를 둘렀음. 떨어지면 안 되잖아, 이 시기에.`,
    comments: (q) => talk('전세 사는 사람의 응원법', `ㄴ 집주인도 ${q.club} 팬이면 벽에 써도 된다`, `'떨어진다'는 말 쓰지 마라. 종이여도 안 됨`),
  },
  {
    id: 'qp-press-9',
    fits: from('press', 'silent'),
    boardTag: '속보',
    title: () => `질문은 길었는데 답은 한 줄 컷`,
    body: (q) => `"${q.quote}" ${q.who} 기자가 작정하고 물었는데 감독은 이 한마디 하고 끝냈음. 소개팅이었으면 계산서 나왔다.`,
    comments: () => talk('그래도 자리는 끝까지 지켰네', 'ㄴ 커피는 다 마시고 갔겠지', '짧은 게 힌트라는 사람 곧 온다', 'ㄴ 왔다. 힌트 맞다'),
  },
  {
    id: 'qp-press-10',
    fits: (q) => from('press', 'calm')(q) && !q.light,
    boardTag: '실시간',
    title: () => `감독 인터뷰 읽다가 졸았다. 칭찬이다`,
    body: (q) => `"${q.quote}" 이렇게 차분한 사람이 우리 팀을 맡고 있으면 걱정은 내일로 미뤄도 된다. 내일은 다시 할 거다.`,
    comments: () => talk('녹음해서 자장가로 올려 줘라', 'ㄴ 이미 우리 애가 듣고 있다', '졸다가 휴대폰 얼굴에 떨어뜨린 사람 손'),
  },
  {
    id: 'qp-press-11',
    fits: from('press', 'bold'),
    boardTag: '개념글',
    title: () => `감독 말에 형광펜으로 밑줄 그었다`,
    body: (q) => `"${q.quote}" 수능 때도 지문을 이렇게 열심히 안 읽었음. ${q.who} 이번 신문은 발톱 깎을 때 안 깐다.`,
    comments: () => talk('신문을 아직 종이로 보냐', 'ㄴ 화면에 그었더니 동생이 물티슈 주더라', '세게 말한 만큼 뛰기만 하면 됨. 그게 제일 어렵지'),
  },
  {
    id: 'qp-press-12',
    fits: (q) => q.channel === 'press' && q.light === true,
    boardTag: '실시간',
    title: () => `회견장에서 우리 감독이 기자들을 웃겼다`,
    body: (q) => `"${q.quote}" 이거 듣고 그날 알람을 한 시간 당겨 놨다. 나 같은 사람 들으라고 하는 말인 거 다 안다.`,
    comments: () => talk('늦게 가면 골 하나는 화장실에서 듣는다', 'ㄴ 나는 그렇게 두 골을 들었다', '농담도 숫자로 하니까 반박이 안 되네'),
  },
];
