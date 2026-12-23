import type { StoryArticle, StoryQuote } from '../../types/storyContext';
import { josa } from '../../utils/josa';

type Topic = NonNullable<StoryQuote['topic']>;
const rivalSaid =
  (stance: StoryQuote['stance'], more?: (c: StoryQuote) => boolean) =>
  (c: StoryQuote): boolean =>
    c.channel === 'rival_manager' && c.stance === stance && (!more || more(c));
const pupilSaid =
  (stance: StoryQuote['stance'], more?: (c: StoryQuote) => boolean) =>
  (c: StoryQuote): boolean =>
    c.channel === 'former_player' && c.stance === stance && (!more || more(c));
const pressSaid =
  (topic: Topic, stance: StoryQuote['stance'], more?: (c: StoryQuote) => boolean) =>
  (c: StoryQuote): boolean =>
    c.channel === 'press' && c.topic === topic && c.stance === stance && (!more || more(c));

/** Whatever he was asked: says nothing about the question. A joke has an article of its own */
const pressSaidAnything =
  (stance: StoryQuote['stance']) =>
  (c: StoryQuote): boolean =>
    c.channel === 'press' && c.stance === stance && !c.light;

/** Short enough to stand in a headline next to a name */
const fitsHeadline = (c: StoryQuote): boolean => c.quote.length > 0 && c.quote.length <= 20;
/** A headline carries no full stop, not even inside the quotation marks */
const bare = (c: StoryQuote): string => c.quote.replace(/\.$/, '');

/**
 * v13.1.0 what our manager said on the phone, in the papers a round later. The match he spoke about may be over by then,
 * and so may the run a paper asked about: no line looks ahead to it or tells how it went. The words themselves are
 * quoted, never retold; a 'silent' answer is a short one, not a missing one.
 * Entries are only ever added at the end.
 */
export const QUOTE_ARTICLES: readonly StoryArticle<StoryQuote>[] = [
  /* ------------------------------------------------------------------ to a rival manager, calm */
  {
    id: 'qt-rival-calm-1',
    fits: rivalSaid('calm'),
    headline: (c) => `${c.who}에게 보낸 답, 목소리는 낮았다`,
    body: (c) =>
      `${josa(c.manager, '은/는')} “${c.quote}”라고 답했습니다. 맞대결 이야기가 오간 대화였지만 불을 붙이는 말은 없었습니다.`,
    comments: () => [
      { text: `우리 감독 답장은 늘 22도임` },
      { text: `ㄴ 에어컨 설정 온도냐 ㅋㅋ`, isReply: true },
      { text: `괜히 말 세게 하면 내가 다 불안해서 난 이게 좋다` },
    ],
  },
  {
    id: 'qt-rival-calm-2',
    fits: rivalSaid('calm'),
    headline: (c) => `말싸움은 없었다, ${c.manager}의 점잖은 답장`,
    body: (c) =>
      `상대 벤치에서 먼저 연락이 왔습니다. ${josa(c.manager, '이/가')} 고른 말은 “${c.quote}”, 그게 전부였습니다.`,
    comments: () => [
      { text: `이 답장 국어 교과서에 실어도 되겠다. 예의 단원에` },
      { text: `기자들 제목 뽑느라 고생했을 듯. 건질 게 없잖아` },
      { text: `ㄴ 그래서 제목이 점잖은 답장인 거임`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-calm-3',
    fits: rivalSaid('calm', fitsHeadline),
    headline: (c) => `‘${bare(c)}’ ${josa(c.manager, '이/가')} 고른 말`,
    body: (c) =>
      `${josa(c.who, '과/와')} 나눈 대화에서 나온 한마디입니다. 더 센 말을 고를 수도 있었을 텐데 ${josa(c.manager, '은/는')} 여기서 멈췄습니다.`,
    comments: () => [
      { text: `이 사람은 배달 늦어도 화 안 낼 것 같음` },
      { text: `ㄴ 우리 지면 그때는 화내 줬으면 좋겠다`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-calm-4',
    fits: rivalSaid('calm', (c) => c.opp !== undefined),
    headline: (c) => `${c.opp}전 이야기에도 ${josa(c.manager, '은/는')} 덤덤했다`,
    body: (c) =>
      `“${c.quote}” ${c.who}에게 이렇게 답한 뒤 덧붙인 말은 없습니다. ${josa(c.opp!, '과/와')} 엮인 자극적인 문장을 찾던 사람이라면 헛수고였을 겁니다.`,
    comments: (c) => [
      { text: `${c.opp} 게시판 갔더니 이 답장으로는 싸움이 안 붙더라` },
      { text: `조용한 사람이 화나면 더 무서운 법이지` },
      { text: `ㄴ 우리 누나 얘기인 줄 알았다`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-calm-5',
    fits: rivalSaid('calm', (c) => c.rank !== undefined),
    headline: (c) => `${c.rank}위 ${c.club} 감독의 조용한 답장`,
    body: (c) =>
      `말로 이기려는 답은 아니었습니다. ${josa(c.manager, '은/는')} ${c.who}에게 “${c.quote}”라고 전했고, 나머지는 경기장 몫으로 남겨 두었습니다.`,
    comments: () => [
      { text: `말은 아끼고 승점은 모으자. 저금통처럼` },
      { text: `이런 답장 보면 나도 댓글 쓸 때 좀 참게 됨` },
      { text: `ㄴ 어제 새벽 두 시에 쓴 거 다 봤다`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ to a rival manager, bold */
  {
    id: 'qt-rival-bold-1',
    fits: rivalSaid('bold'),
    headline: (c) => `${c.manager}, ${c.who}에게 정면으로 받아쳤다`,
    body: (c) =>
      `“${c.quote}” 맞대결을 두고 ${josa(c.manager, '이/가')} 상대 벤치에 건넨 말입니다. 돌려 말하는 구석은 없었습니다.`,
    comments: () => [
      { text: `읽다가 버스에서 소리 낼 뻔했다 ㅋㅋㅋ` },
      { text: `저런 감독 밑에서 뛰면 스트레칭도 두 배로 해야 될 듯` },
      { text: `ㄴ 난 덩달아 계단으로 올라왔다. 8층`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-bold-2',
    fits: rivalSaid('bold', fitsHeadline),
    headline: (c) => `‘${bare(c)}’ ${c.manager}의 답장이 셌다`,
    body: (c) =>
      `${c.who}에게 보낸 말 그대로입니다. 둥글게 다듬은 흔적이 없어 캡처되어 돌아다니기 좋은 문장입니다.`,
    comments: () => [
      { text: `캡처해서 잠금화면으로 해놨다. 저쪽 팬 앞에서 폰 켤 때가 제일 떨림` },
      { text: `ㄴ 저쪽 팬들도 지금 저장 버튼 누르고 있음`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-bold-3',
    fits: rivalSaid('bold', (c) => c.opp !== undefined),
    headline: (c) => `${c.opp} 벤치로 날아간 한마디`,
    body: (c) =>
      `${josa(c.manager, '이/가')} ${c.who}에게 “${c.quote}”라고 했습니다. 돌려 말한 데가 없어 가볍게 읽히지는 않습니다.`,
    comments: (c) => [
      { text: `주장 어깨 무거워지는 소리 여기까지 들림` },
      { text: `${c.opp} 다니는 친구한테 이 기사 보냈더니 읽고 답이 없다` },
      { text: `ㄴ 그 친구 지금 비행기 모드일 듯`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-bold-4',
    fits: rivalSaid('bold', (c) => c.rank !== undefined && c.rank >= 6),
    headline: (c) => `${c.rank}위 팀 감독의 배짱`,
    body: (c) =>
      `움츠러든 기색은 없는 말투였습니다. ${josa(c.manager, '은/는')} ${c.who}에게 “${c.quote}”라고 전했습니다.`,
    comments: (c) => [
      { text: `${c.rank}위가 저런 말 하는 거 솔직히 멋있다` },
      { text: `월급은 그대론데 자신감만 오른 내 모습 같네` },
      { text: `ㄴ 그래도 넌 자신감이라도 올랐네`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-bold-5',
    fits: rivalSaid('bold'),
    headline: (c) => `점잖은 인사는 생략, ${c.manager}의 답장`,
    body: (c) =>
      `의례적인 덕담으로 끝낼 수도 있는 연락이었습니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 써서 ${c.who}에게 보냈습니다.`,
    comments: () => [
      { text: `전송 누르기 전에 한 번은 망설였을까 궁금함` },
      { text: `ㄴ 1초도 안 걸렸을 듯. 문장에 망설임이 없음`, isReply: true },
      { text: `아침 라디오에서 이거 읽어주는데 아나운서도 웃더라` },
    ],
  },
  {
    id: 'qt-rival-bold-6',
    fits: rivalSaid('bold'),
    headline: (c) => `${josa(c.manager, '이/가')} 판을 키웠다`,
    body: (c) =>
      `“${c.quote}” 이 한 줄로 ${c.opp ? `${josa(c.opp, '과/와')}의 맞대결에는` : '두 팀의 맞대결에는'} 이야깃거리가 하나 늘었습니다. ${josa(c.who, '이/가')} 웃으며 넘기기에는 뼈가 있는 문장입니다.`,
    comments: () => [
      { text: `팝콘 사러 간다. 카라멜 맛으로` },
      { text: `말이 앞서는 거 싫다는 사람도 있는데 난 이런 감독이 재밌음` },
      { text: `ㄴ 재밌는 건 맞는데 내 위장은 안 재밌대`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ to a rival manager, hardly a word */
  {
    id: 'qt-rival-silent-1',
    fits: rivalSaid('silent', (c) => c.quote.length > 0),
    headline: (c) => `${c.who}의 연락, ${josa(c.manager, '은/는')} 말을 아꼈다`,
    body: (c) =>
      `상대 감독이 건넨 말에 길게 맞서지 않았습니다. “${c.quote}” ${josa(c.manager, '이/가')} 보낸 말은 짧은 이 답이 전부입니다.`,
    comments: () => [
      { text: `단답도 전략이다` },
      { text: `ㄴ 내 전 남친도 전략가였구나`, isReply: true },
      { text: `상대는 '입력 중' 뜨는 거 보고 장문 기대했을 텐데 웃김` },
    ],
  },
  {
    id: 'qt-rival-silent-2',
    fits: rivalSaid('silent'),
    headline: (c) => `맞대결 앞둔 말씨름에 ${josa(c.manager, '은/는')} 끼지 않았다`,
    body: (c) =>
      `${josa(c.who, '과/와')} ${josa(c.manager, '이/가')} 주고받은 대화는 금방 끝났습니다. “${c.quote}” 예의를 갖춘 이 한마디뿐이라, 싸움 구경을 온 사람은 빈손으로 돌아갑니다.`,
    comments: () => [
      { text: `기자님 분량 채우느라 고생했겠다 ㅋㅋ` },
      { text: `말 많은 감독보다 백 배 낫다. 그 시간에 연습이나 한 번 더 하지` },
    ],
  },
  {
    id: 'qt-rival-silent-3',
    fits: rivalSaid('silent', (c) => c.opp !== undefined && c.quote.length > 0),
    headline: (c) => `${c.opp} 이야기에 ${c.manager}의 말이 짧아졌다`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 들은 대답은 여기까지입니다. 더 붙일 말이 없다는 태도였고, 두 감독의 대화도 거기서 끝났습니다.`,
    comments: () => [
      { text: `속으로는 할 말 백 개 있을 듯. 나였으면 장문 보냄` },
      { text: `ㄴ 그래서 너는 감독이 아니고 난 댓글 쓰는 중이고`, isReply: true },
      { text: `말이 짧으니까 괜히 더 믿음이 가네` },
    ],
  },
  {
    id: 'qt-rival-silent-4',
    fits: rivalSaid('silent'),
    headline: (c) => `한마디 보내고 휴대전화를 내려놓은 ${c.manager}`,
    body: (c) =>
      `${c.who}의 메시지에 돌아간 답은 “${c.quote}”였습니다. 여유인지 조심인지, 읽는 사람마다 해석이 다를 만합니다.`,
    comments: () => [
      { text: `난 여유에 한 표. 저 시간에 비디오 보고 있었을 거임` },
      { text: `배터리가 없었을 수도 있잖아` },
      { text: `ㄴ 감독실에 충전기 하나 놔드려야겠네`, isReply: true },
    ],
  },
  {
    id: 'qt-rival-silent-5',
    fits: rivalSaid('silent', (c) => c.rank !== undefined && c.quote.length > 0),
    headline: (c) => `말싸움은 사양한 ${c.club} 벤치`,
    body: (c) =>
      `리그 ${c.rank}위 팀 감독은 목소리를 높이지 않았습니다. ${josa(c.who, '이/가')} 던진 공은 “${c.quote}”라는 답과 함께 조용히 돌아갔습니다.`,
    comments: () => [
      { text: `공을 왜 돌려줘. 골대에 넣어야지` },
      { text: `ㄴ 오 이건 좀 좋았다. 개추`, isReply: true },
      { text: `말 아끼는 게 금이면 우리 구단 이적 자금 걱정 없겠다` },
    ],
  },

  /* ------------------------------------------------------------------ to an old pupil, warm */
  {
    id: 'qt-pupil-warm-1',
    fits: pupilSaid('warm'),
    headline: (c) => `떠난 ${c.who}에게 ${josa(c.manager, '이/가')} 보낸 말`,
    body: (c) =>
      `“${c.quote}” 이제는 다른 팀에서 뛰는 옛 제자에게 건넨 인사입니다. ${c.club}에서 함께한 시간은 끝났어도 연락처는 지우지 않았습니다.`,
    comments: (c) => [
      { text: `옛날 과외 쌤이 이렇게 답장해 주면 나 다시 배운다` },
      { text: `ㄴ 수업료 얘기 나오기 전까지만 감동이다`, isReply: true },
      { text: `${c.who} 프로필 사진 아직 우리 유니폼이면 울 듯` },
    ],
  },
  {
    id: 'qt-pupil-warm-2',
    fits: pupilSaid('warm', (c) => c.opp !== undefined),
    headline: (c) => `${c.opp} 선수가 된 ${c.who}, 옛 감독의 다정한 답장을 받다`,
    body: (c) =>
      `${josa(c.manager, '은/는')} ${c.who}에게 “${c.quote}”라고 전했습니다. 경기장에서는 막아야 할 상대지만 전화기 안에서는 아직 옛 제자입니다.`,
    comments: () => [
      { text: `이런 거 보면 응원하던 선수 떠나도 덜 미움` },
      { text: `다정한 건 좋은데 우리 전술 얘기는 하지 말고…` },
      { text: `ㄴ 이미 다 알 텐데 뭘 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'qt-pupil-warm-3',
    fits: pupilSaid('warm', fitsHeadline),
    headline: (c) => `‘${bare(c)}’ 옛 제자 ${c.who}에게`,
    body: (c) =>
      `${josa(c.manager, '이/가')} 떠난 선수에게 남긴 말입니다. 계약서에는 없는 문장이고, ${c.club} 라커룸에 남은 선수들도 한 번쯤 읽어 볼 만합니다.`,
    comments: () => [
      { text: `우리 아빠 카톡보다 다정하네` },
      { text: `ㄴ 우리 아빠는 답이 'ㅇㅇ'임`, isReply: true },
    ],
  },
  {
    id: 'qt-pupil-warm-4',
    fits: pupilSaid('warm'),
    headline: (c) => `이적은 끝났고 인사는 남았다, ${josa(c.manager, '과/와')} ${c.who}`,
    body: (c) =>
      `팀을 옮긴 선수와는 연락이 뜸해지기 마련입니다. 그런데 ${josa(c.manager, '은/는')} ${c.who}에게 “${c.quote}”라는 말을 보냈습니다.`,
    comments: (c) => [
      { text: `${c.who} 떠날 때 나도 이런 말 하고 싶었는데 욕부터 나왔음` },
      { text: `ㄴ 지금이라도 써라. 여기 다 읽는다`, isReply: true },
      { text: `우리 동호회 회장은 나 나갈 때 조끼 반납하라는 말만 했는데` },
    ],
  },
  {
    id: 'qt-pupil-warm-5',
    fits: pupilSaid('warm'),
    headline: (c) => `${c.manager}, 옛 제자 이야기에 말이 부드러워졌다`,
    body: (c) =>
      `${josa(c.who, '과/와')} 나눈 대화에서 ${josa(c.manager, '은/는')} “${c.quote}”라고 말했습니다. 같은 라커룸을 쓰던 시절은 끝났어도 답장은 빠뜨리지 않았습니다.`,
    comments: () => [
      { text: `이 기사 읽고 헤어진 룸메이트한테 연락했다` },
      { text: `ㄴ 룸메 답장 왔냐? 궁금해서 그럼`, isReply: true },
      { text: `좋게 헤어지는 것도 실력임` },
    ],
  },
  {
    id: 'qt-pupil-warm-6',
    fits: pupilSaid('warm', (c) => c.opp !== undefined),
    headline: (c) => `${c.club} 감독이 ${c.opp} 선수를 챙긴 이유`,
    body: (c) =>
      `이유는 간단합니다. ${josa(c.who, '이/가')} 이 팀 선수였기 때문입니다. ${josa(c.manager, '이/가')} 전한 말은 “${c.quote}”, 옛정이 묻어나는 한 줄입니다.`,
    comments: () => [
      { text: `둘이 만나면 유니폼도 바꿔 입을 사이네` },
      { text: `ㄴ 그 유니폼 나 주면 액자에 넣을 거임`, isReply: true },
      { text: `나도 이 선수 소식은 아직 알림 켜놨다` },
    ],
  },

  /* ------------------------------------------------------------------ to an old pupil, edgy */
  {
    id: 'qt-pupil-edgy-1',
    fits: pupilSaid('edgy'),
    headline: (c) => `${josa(c.manager, '과/와')} ${c.who}, 연락은 곱지 않았다`,
    body: (c) =>
      `“${c.quote}” ${josa(c.manager, '이/가')} 떠난 선수에게 보낸 말입니다. 안부를 묻는 문장으로 읽기는 어렵습니다.`,
    comments: () => [
      { text: `헤어진 연인 카톡 훔쳐본 기분임. 손에 땀 남` },
      { text: `ㄴ 난 휴지 한 장 뽑아 놓고 읽었다`, isReply: true },
      { text: `둘 다 할 말 많아 보이는데 커피라도 한잔하면서 풀어라` },
    ],
  },
  {
    id: 'qt-pupil-edgy-2',
    fits: pupilSaid('edgy', (c) => c.opp !== undefined),
    headline: (c) => `${c.opp}에 있는 옛 제자에게 날아간 쓴소리`,
    body: (c) =>
      `받는 사람은 ${c.who}, 보낸 사람은 ${c.manager}입니다. “${c.quote}”라는 말에는 옛정보다 승부욕이 먼저 보입니다.`,
    comments: (c) => [
      { text: `${c.opp} 라커룸 벽에 이거 붙어 있을 거 같은데 괜찮냐` },
      { text: `감독도 사람인데 서운할 수 있지. 나였으면 전화번호 바꿈` },
    ],
  },
  {
    id: 'qt-pupil-edgy-3',
    fits: pupilSaid('edgy', fitsHeadline),
    headline: (c) => `‘${bare(c)}’ ${c.who} 향한 말에 가시가 있다`,
    body: (c) =>
      `${josa(c.manager, '이/가')} 떠난 선수에게 보낸 답입니다. 봐주는 구석이 없어서, 둘이 함께 찍은 사진 밑에 붙여 놓으면 제법 서늘합니다.`,
    comments: () => [
      { text: `손 흔들며 보내줄 수도 있었을 텐데 여기까지 왔네` },
      { text: `ㄴ 잘 가라가 아니라 그냥 가라였나 봄 ㅋㅋ`, isReply: true },
      { text: `점심 먹다가 이 기사 보고 국 식었다` },
    ],
  },
  {
    id: 'qt-pupil-edgy-4',
    fits: pupilSaid('edgy'),
    headline: (c) => `${c.who} 이름에 말이 매워진 ${c.manager}`,
    body: (c) =>
      `${c.club}에서 함께 지낸 사이라고는 믿기 힘든 온도입니다. ${josa(c.manager, '이/가')} 그에게 전한 말은 “${c.quote}”, 뒤에 붙은 말은 없습니다.`,
    comments: () => [
      { text: `매운 떡볶이 먹으면서 읽었는데 기사가 더 매움` },
      { text: `ㄴ 우유 마시고 다시 읽어라`, isReply: true },
      { text: `우리 팀 떠난 선수 응원하던 사람들 오늘 조용하네` },
    ],
  },
  {
    id: 'qt-pupil-edgy-5',
    fits: pupilSaid('edgy'),
    headline: (c) => `좋게 끝나지 못한 대화, 상대는 ${c.who}`,
    body: (c) =>
      `한때 같은 벤치를 쓰던 두 사람입니다. 이번에는 ${josa(c.manager, '이/가')} “${c.quote}”라고 했고, 대화는 거기서 더 따뜻해지지 않았습니다.`,
    comments: (c) => [
      { text: `${c.who} 있을 때 같이 찍은 사진 구단 계정에 아직 있던데` },
      { text: `ㄴ 누가 가서 좋아요 눌러봐라. 분위기 보게`, isReply: true },
    ],
  },
  {
    id: 'qt-pupil-edgy-6',
    fits: pupilSaid('edgy', (c) => c.opp !== undefined),
    headline: (c) => `${c.manager}, ${c.opp}의 ${c.who}에게 선을 그었다`,
    body: (c) =>
      `이제는 남의 팀 선수라는 말투였습니다. “${c.quote}” ${c.club} 감독이 옛 제자에게 남긴 말은 이게 전부입니다.`,
    comments: () => [
      { text: `옷장에 있는 그 선수 유니폼 오늘 당근에 올린다` },
      { text: `ㄴ 가격 좀 깎아줘. 잠옷으로 입게`, isReply: true },
      { text: `너무 세다고 생각했는데 떠날 때 생각하면 또 이해가 감` },
    ],
  },

  /* ------------------------------------------------------------------ to the press */
  {
    id: 'qt-press-winrun-calm',
    fits: pressSaid('win_run', 'calm'),
    headline: (c) => `연승 이야기에도 ${josa(c.manager, '은/는')} 들뜨지 않았다`,
    body: (c) =>
      `연승을 두고 나온 ${c.who}의 질문에 ${josa(c.manager, '은/는')} “${c.quote}”라고 답했습니다. 자랑할 만한 자리에서 자랑은 나오지 않았습니다.`,
    comments: () => [
      { text: `감독이 안 들뜨니까 내가 대신 들떠 있음. 어제 치킨 두 마리` },
      { text: `ㄴ 이기는 동안 살찌는 건 팬의 의무다`, isReply: true },
      { text: `이런 말 하는 팀이 오래 이기더라` },
    ],
  },
  {
    id: 'qt-press-winrun-bold',
    fits: pressSaid('win_run', 'bold'),
    headline: (c) => `연승을 묻자 ${josa(c.manager, '은/는')} 겸손을 접어 뒀다`,
    body: (c) =>
      `“${c.quote}” 연승 이야기를 꺼내자 나온 대답입니다. ${c.who} 취재진이 준비한 다음 질문이 필요 없어질 만큼 거침없는 말이었습니다.`,
    comments: () => [
      { text: `연승 얘기에 이런 말이면 난 그냥 노래로 듣는다` },
      { text: `지는 날마다 이 기사 끌려 나올 텐데 그때는 내 폰 꺼둔다` },
      { text: `ㄴ 전원 버튼 위치 미리 확인해둬라 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'qt-press-winrun-silent',
    fits: pressSaid('win_run', 'silent'),
    headline: (c) => `연승을 묻는 말에 ${josa(c.manager, '은/는')} 대답을 줄였다`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 연승을 두고 받아 온 말은 여기까지입니다. 잘나갈 때 말이 많아지는 감독도 있지만 ${josa(c.manager, '은/는')} 줄이는 쪽이었습니다.`,
    comments: () => [
      { text: `이길 때 말 많이 하면 닳는다. 잘했다` },
      { text: `ㄴ 우리 할머니 김치찌개 비결도 아무도 모름`, isReply: true },
    ],
  },
  {
    id: 'qt-press-slump-calm',
    fits: pressSaid('slump', 'calm'),
    headline: (c) => `부진을 묻는 말에도 ${josa(c.manager, '은/는')} 차분했다`,
    body: (c) =>
      `듣기 좋은 질문은 아니었습니다. ${c.who} 기자에게 ${josa(c.manager, '은/는')} “${c.quote}”라고 답했고, 목소리가 높아지는 일은 없었습니다.`,
    comments: () => [
      { text: `화 안 낸 거 하나는 칭찬한다. 그래도 이겨줘` },
      { text: `요즘 경기 있는 날마다 두통약 챙김` },
      { text: `ㄴ 난 아예 박스로 사놨다`, isReply: true },
    ],
  },
  {
    id: 'qt-press-slump-bold',
    fits: pressSaid('slump', 'bold'),
    headline: (c) => `부진에도 물러서지 않은 ${c.manager}의 한마디`,
    body: (c) =>
      `변명을 기대한 질문이었다면 빗나갔습니다. ${josa(c.manager, '은/는')} ${josa(c.who, '과/와')} 만나 “${c.quote}”라고 잘라 말했습니다.`,
    comments: () => [
      { text: `말은 시원한데 순위표 보면 다시 답답해짐` },
      { text: `ㄴ 그래서 난 기사만 읽고 순위표는 안 연다`, isReply: true },
      { text: `좋다 이 말 믿고 표 한 장 더 샀다. 환불 안 되는 걸로` },
    ],
  },
  {
    id: 'qt-press-slump-silent',
    fits: pressSaid('slump', 'silent'),
    headline: (c) => `부진 묻는 질문, ${josa(c.manager, '은/는')} 길게 답하지 않았다`,
    body: (c) =>
      `할 말이 많을수록 짧아지는 날이 있습니다. ${c.who} 기자가 받아 적은 대답은 “${c.quote}” 한 줄이었습니다.`,
    comments: () => [
      { text: `나도 성적표 받은 날 부모님 앞에서 저랬다` },
      { text: `ㄴ 그리고 방에 들어가서 문 닫았지`, isReply: true },
      { text: `길게 변명하는 것보다 낫다. 훈련장 불이나 늦게까지 켜놔라` },
    ],
  },
  {
    id: 'qt-press-window-calm',
    fits: pressSaid('window', 'calm'),
    headline: (c) => `이적 시장 질문에도 ${josa(c.manager, '은/는')} 차분했다`,
    body: (c) =>
      `돈이 오간 이야기를 ${c.who} 기자가 꺼냈습니다. “${c.quote}”라는 답은 팬들의 기대를 부풀리지도 꺾지도 않았습니다.`,
    comments: () => [
      { text: `이적료 기사만 봐도 내 심장은 뛰는데 감독은 저 온도네` },
      { text: `ㄴ 네 돈도 아닌데 왜 네 심장이 뛰냐`, isReply: true },
    ],
  },
  {
    id: 'qt-press-window-bold',
    fits: pressSaid('window', 'bold'),
    headline: (c) => `이적 시장을 두고 한 ${c.manager}의 말, 힘이 실렸다`,
    body: (c) =>
      `${c.who} 인터뷰에서 ${josa(c.manager, '은/는')} “${c.quote}”라고 말했습니다. 돈이 걸린 결정을 두고 이만큼 자신 있게 말하는 감독은 흔치 않습니다.`,
    comments: () => [
      { text: `캡처했다. 시즌 끝나는 날 다시 열어 보려고 알람도 걸어 둠` },
      { text: `ㄴ 알람 울리면 여기에도 좀 알려 줘라`, isReply: true },
      { text: `감독이 이렇게 말하니까 나도 괜히 어깨 펴고 장 봤다` },
    ],
  },
  {
    id: 'qt-press-window-silent',
    fits: pressSaid('window', 'silent'),
    headline: (c) => `이적 이야기 나오자 말을 줄인 ${c.manager}`,
    body: (c) =>
      `속사정을 듣고 싶던 ${c.who} 기자의 질문은 금방 막혔습니다. ${josa(c.manager, '이/가')} 이적 시장을 두고 남긴 말은 “${c.quote}”가 전부입니다.`,
    comments: () => [
      { text: `짧게 답할 때가 제일 궁금하다. 과자 봉지 뜯어 놓고 다음 기사 기다리는 중` },
      { text: `ㄴ 저번에도 그러다가 과자만 다 먹었잖아`, isReply: true },
    ],
  },
  {
    id: 'qt-press-eve-calm',
    fits: pressSaid('rival_eve', 'calm', (c) => c.opp !== undefined && !c.light),
    headline: (c) => `${c.opp}전 질문에 ${c.manager}, 평소와 같은 대답`,
    body: (c) =>
      `맞대결을 두고 ${josa(c.who, '이/가')} 물었습니다. ${josa(c.manager, '은/는')} 목소리를 높이지 않고 “${c.quote}”라고 답했습니다.`,
    comments: (c) => [
      { text: `감독은 차분한데 난 ${c.opp} 이름만 봐도 손톱 물어뜯음` },
      { text: `ㄴ 장갑 끼고 봐라. 나 그걸로 고쳤다`, isReply: true },
      { text: `감독까지 흥분했으면 우리 집 리모컨이 위험했다` },
    ],
  },
  {
    id: 'qt-press-eve-bold',
    fits: pressSaid('rival_eve', 'bold', (c) => c.opp !== undefined),
    headline: (c) => `${c.manager}, ${c.opp}전 앞에서 숨기지 않은 자신감`,
    body: (c) =>
      `“${c.quote}” ${c.opp}전을 두고 ${c.who}에 남긴 말입니다. 신문 가판대에 큰 글씨로 걸리기 좋은 문장입니다.`,
    comments: () => [
      { text: `신문 사서 현관문에 붙였다. 옆집이 저쪽 팬이라` },
      { text: `ㄴ 관리사무소에서 전화 온다`, isReply: true },
      { text: `카페에서 이 기사 펴 놨다가 저쪽 팬 사장님이랑 눈 마주침` },
    ],
  },
  {
    id: 'qt-press-eve-silent',
    fits: pressSaid('rival_eve', 'silent', (c) => c.opp !== undefined),
    headline: (c) => `${c.opp} 묻는 질문은 넘어간 ${c.manager}`,
    body: (c) =>
      `${josa(c.who, '이/가')} 바란 것은 도발 한 줄이었을 겁니다. ${josa(c.manager, '은/는')} “${c.quote}”라고만 답했고, 지면에는 빈칸이 조금 남았습니다.`,
    comments: () => [
      { text: `빈칸에 내 댓글 실어주면 안 되냐. 할 말 많은데` },
      { text: `ㄴ 네 댓글 실리면 신문사 문 닫는다 ㅋㅋ`, isReply: true },
    ],
  },
  {
    id: 'qt-press-small-calm',
    fits: pressSaid('small_club', 'calm'),
    headline: (c) => `작은 구단의 순위 이야기, ${josa(c.manager, '은/는')} 담담했다`,
    body: (c) =>
      `구단 크기와 순위를 나란히 놓은 ${c.who}의 질문이었습니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 답했고, 우쭐하는 말은 덧붙이지 않았습니다.`,
    comments: () => [
      { text: `작은 구단 맞지. 대신 매점 아주머니가 내 이름 아심` },
      { text: `ㄴ 우리 매점은 핫도그도 하나 더 준다`, isReply: true },
      { text: `큰 팀 팬은 이 기분 모를 거다` },
    ],
  },
  {
    id: 'qt-press-small-bold',
    fits: pressSaid('small_club', 'bold'),
    headline: (c) => `작은 구단의 순위를 묻자 ${josa(c.manager, '이/가')} 어깨를 폈다`,
    body: (c) =>
      `“${c.quote}” 작은 구단이라는 꼬리표를 꺼낸 ${c.who} 기자에게 돌아온 말입니다. ${c.club} 팬이라면 스크랩해 둘 만한 대답입니다.`,
    comments: () => [
      { text: `이 말 티셔츠로 만들어 팔아라. 세 장 산다` },
      { text: `우리가 작다고? 우리 동네 응원 모임 보면 그 말 못 할 텐데. 열두 명임` },
      { text: `ㄴ 저번엔 열한 명이었는데 늘었네`, isReply: true },
    ],
  },
  {
    id: 'qt-press-small-silent',
    fits: pressSaid('small_club', 'silent'),
    headline: (c) => `작은 구단의 순위를 묻는 말, ${josa(c.manager, '은/는')} 짧게 넘겼다`,
    body: (c) =>
      `작은 구단이 순위표에서 눈에 띄면 따라붙는 질문입니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 답했고, 이야기는 거기서 접혔습니다.`,
    comments: () => [
      { text: `감독이 설레발 안 치는 거 마음에 든다. 난 이미 쳤지만` },
      { text: `이런 질문 받을 때마다 유니폼 하나 더 사고 싶어짐` },
      { text: `ㄴ 구단이 이 댓글 좋아하겠다`, isReply: true },
    ],
  },
  {
    id: 'qt-press-youth-calm',
    fits: pressSaid('youth', 'calm'),
    headline: (c) => `어린 선수 이야기에 ${c.manager}, 서두르지 않았다`,
    body: (c) =>
      `${c.who} 기자의 질문은 유스 출신 선수에 관한 것이었습니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 답하며 조급한 기색을 보이지 않았습니다.`,
    comments: () => [
      { text: `애들은 밥 먹고 잠 잘 자면 큰다. 조급해하지 말자` },
      { text: `유스 경기 보러 가면 학부모석에서 귤 나눠줌. 다들 가봐라` },
      { text: `ㄴ 귤 때문에 간다 이번 주`, isReply: true },
    ],
  },
  {
    id: 'qt-press-youth-bold',
    fits: pressSaid('youth', 'bold'),
    headline: (c) => `${c.manager}, 아카데미에 힘을 실어 준 한마디`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 유스 이야기를 묻자 돌아온 대답입니다. ${c.club} 아카데미 식당 벽에 붙여 놓아도 어울릴 문장입니다.`,
    comments: () => [
      { text: `이거 읽고 조카한테 축구화 사줬다. 여섯 살임` },
      { text: `ㄴ 십 년만 기다리면 되겠네 ㅋㅋ`, isReply: true },
      { text: `유니폼에 유스 출신 이름 새기러 간다. 사이즈 품절이면 운다` },
    ],
  },
  {
    id: 'qt-press-youth-silent',
    fits: pressSaid('youth', 'silent'),
    headline: (c) => `유스 기용 질문에 ${josa(c.manager, '은/는')} 말을 아꼈다`,
    body: (c) =>
      `어린 선수들에 관해 ${josa(c.who, '이/가')} 물었습니다. 돌아온 답은 “${c.quote}”, 괜한 기대를 얹지 않으려는 뜻일 수도 있습니다.`,
    comments: () => [
      { text: `신문이 띄워 주는 순간 그 애 SNS 난리 남. 말 아끼길 잘했다` },
      { text: `난 이미 유스 명단 출력해서 형광펜 칠해놨는데` },
      { text: `ㄴ 형광펜 색깔별로 뭔 뜻인지 좀 풀어봐`, isReply: true },
    ],
  },
  {
    id: 'qt-press-title-calm',
    fits: pressSaid('title', 'calm'),
    headline: (c) => `우승 묻는 질문에 ${josa(c.manager, '은/는')} 발밑부터 봤다`,
    body: (c) =>
      `${josa(c.who, '이/가')} 우승 경쟁을 묻자 ${josa(c.manager, '은/는')} “${c.quote}”라고 했습니다. 앞서 나가는 말은 피한 대답이었습니다.`,
    comments: () => [
      { text: `감독 대신 내가 말한다. 우승` },
      { text: `ㄴ 야 부정 탄다 지워라. 소금 가져와`, isReply: true },
      { text: `카퍼레이드 할 길 이미 지도에 찍어놓은 사람 나와` },
    ],
  },
  {
    id: 'qt-press-title-bold',
    fits: pressSaid('title', 'bold'),
    headline: (c) => `우승 이야기를 피하지 않은 ${c.manager}`,
    body: (c) =>
      `보통은 돌려 말하는 질문입니다. ${josa(c.manager, '은/는')} ${c.who} 기자에게 “${c.quote}”라고 말했고, 우승 경쟁의 부담도 함께 짊어졌습니다.`,
    comments: () => [
      { text: `우리 감독 입에서 이런 말 나올 때까지 오래도 기다렸다` },
      { text: `방금 연차 하나 남겨놨음. 우승하면 그날 쓴다` },
      { text: `ㄴ 난 이틀 남겼다. 하루는 숙취`, isReply: true },
    ],
  },
  {
    id: 'qt-press-title-silent',
    fits: pressSaid('title', 'silent'),
    headline: (c) => `우승 묻는 말에 대답이 줄어든 ${c.manager}`,
    body: (c) =>
      `듣고 싶은 말이 분명한 질문이었습니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 답했고, ${c.who} 기사도 그만큼 짧아졌습니다.`,
    comments: () => [
      { text: `우리 집에서도 금지어임. 말하는 사람 설거지` },
      { text: `ㄴ 어제 내가 말해서 고무장갑 끼고 이거 쓴다`, isReply: true },
    ],
  },
  {
    id: 'qt-press-ko-calm',
    fits: pressSaid('knockout', 'calm'),
    headline: (c) => `토너먼트 이야기에도 ${josa(c.manager, '은/는')} 담담했다`,
    body: (c) =>
      `토너먼트를 앞둔 마음을 ${josa(c.who, '이/가')} 물었습니다. ${josa(c.manager, '은/는')} “${c.quote}”라고 답했고, 목소리는 리그 경기를 말할 때와 다르지 않았습니다.`,
    comments: () => [
      { text: `감독이 담담하면 뭐 하냐. 난 토너먼트 날이면 밥을 못 먹는데` },
      { text: `ㄴ 바나나라도 먹어라. 연장 가면 두 시간 반이다`, isReply: true },
      { text: `토너먼트는 충전기 꽂고 보는 거다. 경험담임` },
    ],
  },
  {
    id: 'qt-press-ko-bold',
    fits: pressSaid('knockout', 'bold'),
    headline: (c) => `토너먼트를 묻자 목소리가 커진 ${c.manager}`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 토너먼트 이야기를 묻자 나온 말입니다. 조심스러운 말이 더 어울리는 무대라 유난히 크게 들립니다.`,
    comments: () => [
      { text: `이 말 듣고 결승 도시 숙소부터 찾아봤다. 무료 취소 되는 걸로` },
      { text: `ㄴ 무료 취소에서 신뢰도 보이네 ㅋㅋ`, isReply: true },
      { text: `감독이 이러면 선수들 신발 끈도 저절로 묶이겠다` },
    ],
  },
  {
    id: 'qt-press-ko-silent',
    fits: pressSaid('knockout', 'silent'),
    headline: (c) => `토너먼트 구상 묻자 ${josa(c.manager, '은/는')} 말을 줄였다`,
    body: (c) =>
      `상대 벤치도 신문은 읽습니다. ${josa(c.who, '이/가')} 토너먼트를 두고 받아 적은 말은 “${c.quote}”뿐입니다.`,
    comments: () => [
      { text: `말 줄인 만큼 페널티 연습이나 더 했으면` },
      { text: `우리 집도 토너먼트 날엔 밥상에서 아무도 말 안 함` },
      { text: `ㄴ 숟가락 소리만 나지. 우리 집인 줄`, isReply: true },
    ],
  },

  /* ------------------------------------------------------------------ in front of the press, with a joke */
  {
    id: 'qt-press-light-1',
    fits: (c) => c.channel === 'press' && c.light === true && c.opp !== undefined,
    headline: (c) => `${c.opp}전 앞둔 회견장, 감독 한마디에 웃음이 돌았다`,
    body: (c) =>
      `“${c.quote}” ${c.who} 기자가 상대 벤치에 한마디를 부탁하자 나온 대답입니다. 받아 적던 기자들도 웃었습니다.`,
    comments: () => [
      { text: `도발을 해 달라니까 안내 방송을 하고 있네 ㅋㅋ` },
      { text: `ㄴ 이런 안내 방송이면 지하철에서도 듣는다`, isReply: true },
      { text: `웃긴 건 웃긴 거고 그날 진짜 일찍 가야겠다` },
    ],
  },

  /* ------------------------------------------------------------------ to the press, whatever the question was */
  {
    id: 'qt-press-any-calm-1',
    fits: pressSaidAnything('calm'),
    headline: (c) => `${c.who}의 질문, ${c.manager}의 답은 차분했다`,
    body: (c) =>
      `“${c.quote}” ${c.who} 기자의 질문에 ${josa(c.manager, '이/가')} 남긴 답입니다. 크게 뽑을 제목은 없어도 읽는 사람 마음은 편해지는 말입니다.`,
    comments: () => [
      { text: `이 인터뷰 읽고 커피 대신 보리차 마심` },
      { text: `ㄴ 감독 말투가 원래 보리차 쪽이긴 함`, isReply: true },
      { text: `차분한 건 감독이 하고 난리는 내가 친다. 분업임` },
    ],
  },
  {
    id: 'qt-press-any-calm-2',
    fits: pressSaidAnything('calm'),
    headline: (c) => `주워 담을 말이 없는 ${c.manager}의 인터뷰`,
    body: (c) =>
      `${c.who} 기자에게 ${josa(c.manager, '은/는')} “${c.quote}”라고 말했습니다. 세게 한마디 해 주기를 바란 사람은 아쉽겠지만, 나중에 곤란해질 문장도 없습니다.`,
    comments: () => [
      { text: `나는 어제 여기 쓴 댓글도 아직 주워 담는 중인데` },
      { text: `ㄴ 그거 이미 다들 봤다. 포기해라`, isReply: true },
      { text: `저렇게 말하는 법 가르치는 학원 있으면 등록한다` },
    ],
  },
  {
    id: 'qt-press-any-calm-3',
    fits: pressSaidAnything('calm'),
    headline: () => `질문은 뜨거웠고 대답은 미지근했다`,
    body: (c) =>
      `${josa(c.who, '이/가')} 물었고, ${josa(c.manager, '은/는')} “${c.quote}”라고 했습니다. 데일 걱정 없이 읽을 수 있는 온도입니다.`,
    comments: () => [
      { text: `미지근한 물이 몸에 좋다더라` },
      { text: `ㄴ 우리 할머니가 보낸 줄 알았다`, isReply: true },
      { text: `끓는 건 응원석이 맡을게. 감독은 식히기만 해라` },
    ],
  },
  {
    id: 'qt-press-any-bold-1',
    fits: pressSaidAnything('bold'),
    headline: (c) => `다듬을 필요가 없는 ${c.manager}의 한마디`,
    body: (c) =>
      `“${c.quote}” ${josa(c.manager, '이/가')} ${c.who} 기자에게 한 말입니다. 줄이지 않고 그대로 실어도 제목이 되는 문장입니다.`,
    comments: () => [
      { text: `기자님 오늘 일찍 퇴근하셨겠다. 제목을 감독이 써 줌` },
      { text: `ㄴ 월급은 반반 나눠야지`, isReply: true },
      { text: `이 문장 화이트보드에 썼다가 팀장님이 회의 안건인 줄 아셨다` },
    ],
  },
  {
    id: 'qt-press-any-bold-2',
    fits: pressSaidAnything('bold'),
    headline: (c) => `${c.manager}, 돌려 말하지 않았다`,
    body: (c) =>
      `${c.who} 기자의 질문에 ${josa(c.manager, '은/는')} “${c.quote}”라고 답했습니다. 정말 그대로 써도 되는지 한 번 더 확인하고 싶어지는 말입니다.`,
    comments: () => [
      { text: `돌려 말하는 건 세탁기한테 맡기자` },
      { text: `ㄴ 이런 댓글 쓰려고 회원 가입했냐`, isReply: true },
      { text: `속은 시원한데 경기 날까지 심장이 쉴 틈이 없겠다` },
    ],
  },
  {
    id: 'qt-press-any-bold-3',
    fits: pressSaidAnything('bold'),
    headline: (c) => `큰 글씨로 실린 ${c.manager}의 말`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 받아 온 한마디입니다. 잘되면 두고두고 인용되고, 안되면 더 오래 인용될 말입니다.`,
    comments: () => [
      { text: `어느 쪽이든 이 기사는 장수하겠네` },
      { text: `ㄴ 우리 집 거북이보다 오래 산다에 한 표`, isReply: true },
      { text: `저렇게 말해 놓고 나처럼 이불 차고 있는 건 아니겠지` },
    ],
  },
  {
    id: 'qt-press-any-silent-1',
    fits: pressSaidAnything('silent'),
    headline: (c) => `${c.who}의 질문에 돌아온 짧은 대답`,
    body: (c) =>
      `${josa(c.manager, '은/는')} “${c.quote}”라고만 했습니다. 더 캐물을 틈이 없었고, 이 기사도 여기까지입니다.`,
    comments: () => [
      { text: `기사가 내 자기소개서보다 짧다` },
      { text: `ㄴ 합격은 감독이 했네`, isReply: true },
      { text: `스크롤 내리려다 끝나서 깜짝 놀람` },
    ],
  },
  {
    id: 'qt-press-any-silent-2',
    fits: pressSaidAnything('silent'),
    headline: () => `긴 질문, 짧은 대답`,
    body: (c) =>
      `${c.who} 기자가 들은 말은 “${c.quote}”, 그뿐이었습니다. 남은 지면을 무엇으로 채울지는 신문사의 고민이 됐습니다.`,
    comments: () => [
      { text: `남은 지면에 십자말풀이 넣어 주세요` },
      { text: `ㄴ 가로 1번, 말을 아끼는 사람. 두 글자`, isReply: true },
      { text: `나도 소개팅에서 저렇게 답했다가 집에 일찍 왔다` },
    ],
  },
  {
    id: 'qt-press-any-silent-3',
    fits: pressSaidAnything('silent'),
    headline: (c) => `말을 아낀 ${c.manager}, 받아 적을 것도 적었다`,
    body: (c) =>
      `“${c.quote}” ${josa(c.who, '이/가')} 건진 문장은 이것 하나입니다. 짧은 말은 잘라 쓸 수도 없어서 그대로 싣습니다.`,
    comments: () => [
      { text: `편집 당할 일이 없는 말하기. 똑똑하다` },
      { text: `우리 아들도 학교 어땠냐고 물으면 저 길이로 답함` },
      { text: `ㄴ 그 집 아들 감독 시켜라`, isReply: true },
    ],
  },
];
