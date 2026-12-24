import type { ManagerEventChoiceDef, ManagerEventSceneId, ManagerEventTemplate } from '../types/condition';
import type { LeagueId } from '../types/league';
import type { NextFixtureKind } from '../types/managerMoment';
import type { PhoneMood, PhoneNewsCue } from '../types/managerPhone';
import type { RivalryMomentKind, RivalryStage, RivalStance } from '../types/rivalry';
import type { StoryExPlayer } from '../types/storyContext';

/**
 * v13.1.0 what the managers of our rivals, our old pupils and the reporters write to the phone, and what can be
 * answered. A script only names facts of its case: `{score}` is filled when it is sent, and a wording whose facts
 * are missing is never offered. The save keeps script ids and the position of a wording, so entries (and wordings)
 * are only ever added at the end.
 */
export type PhoneStoryChannel = 'rival_manager' | 'former_player' | 'press';
export type PhoneStance = PhoneNewsCue['stance'];
export type PhonePressTopic = NonNullable<PhoneNewsCue['topic']>;
export type PhoneFacts = Record<string, string | number>;

/** Everything seen from the other bench: his wins, his goals first */
export interface RivalPhoneCase {
  /** 0 just the next opponent, 1 신경전, 2 라이벌, 3 숙적 */
  stage: RivalryStage;
  /** every meeting of the run is on record; without it no text may count them or call one the first */
  counted: boolean;
  p: number;
  w: number;
  d: number;
  l: number;
  /** goals of both sides in those meetings */
  goals: number;
  /** his wins in a row over us (+) or defeats (-); 0 when not every meeting is on record */
  run: number;
  prev?: { result: 'W' | 'D' | 'L'; isLeague: boolean };
  /** named from our side, as the save keeps it (`late_win`: we beat him late) */
  memory?: RivalryMomentKind;
  /** has the side that was beaten that day won against the other since; missing when nobody counted */
  isPaid?: boolean;
  duel?: 'title' | 'top4';
  next: { kind: NextFixtureKind; isFinal: boolean; leg?: 'single' | 'first' | 'second'; hisLead?: number };
  /** league places, when the table means something and both are in it */
  ourRank?: number;
  hisRank?: number;
  /** league matches after the one ahead */
  left?: number;
  season: number;
}

export interface ExPhoneCase {
  ex: StoryExPlayer;
  /** his line in the match just played; missing when the match is still ahead */
  after?: { goals: number; result: 'W' | 'D' | 'L'; minutes: number };
  weAreHome: boolean;
  /** one of the two goes through after it; false before a first leg and before a final */
  isKnockout: boolean;
  isFinal: boolean;
}

export interface PressPhoneCase {
  topic: PhonePressTopic;
  season: number;
  stage: RivalryStage;
  duel?: 'title' | 'top4';
  /** meetings with the next opponent on record */
  met: number;
  /** league matches in a row won or lost (the topic says which) */
  run: number;
  rank: number;
  /** where the club finished last season */
  lastRank?: number;
  /** title race: points to the leader, or to second place while first */
  gap?: number;
  next?: { kind: NextFixtureKind; isFinal: boolean; leg?: 'single' | 'first' | 'second'; ourLead?: number };
  /** the deal the reporter asks about */
  deal?: 'in' | 'out';
  youth?: { goals: number; isMom: boolean };
}

export interface PhoneScript<C, S extends PhoneStance = PhoneStance> {
  id: string;
  /** the more it knows about the two, the earlier it is told (1 always fits, 5 a final they lost to us) */
  weight: 1 | 2 | 3 | 4 | 5;
  mood: PhoneMood;
  fits: (c: C) => boolean;
  wordings: readonly string[];
  /** the words sent back */
  replies: Readonly<Record<S, string>>;
}

/** Goals enough to joke about */
const isHighScoring = (c: Pick<RivalPhoneCase, 'p' | 'goals'>): boolean => c.goals >= c.p * 2.5;
const isGoalFeast = (c: Pick<RivalPhoneCase, 'p' | 'goals'>): boolean => c.p >= 3 && isHighScoring(c);
const rivalMemory = (kind: RivalryMomentKind) => (c: RivalPhoneCase) => c.memory === kind;
/** Nobody waves with an old score, or waits for the day to settle it, once it has been settled */
const openScore = (kind: RivalryMomentKind) => (c: RivalPhoneCase) => c.memory === kind && c.isPaid === false;
/** Nights that hurt us, and nights that hurt them */
export const HURT_US: readonly (RivalryMomentKind | undefined)[] = ['heavy_loss', 'late_loss', 'collapse', 'ko_loss', 'final_loss'];
export const HURT_THEM: readonly (RivalryMomentKind | undefined)[] = ['heavy_win', 'late_win', 'comeback', 'ko_win', 'final_win'];
const feud = (c: RivalPhoneCase): boolean => c.stage >= 2;
const isCupTie = (c: RivalPhoneCase): boolean => c.next.kind === 'cup' && !c.next.isFinal;
const isSecondLeg = (c: RivalPhoneCase): boolean => c.next.kind === 'ucl_knockout' && c.next.leg === 'second';

export const RIVAL_SCRIPTS: ReadonlyArray<PhoneScript<RivalPhoneCase, RivalStance>> = [
  {
    id: 'rv_late_lost',
    weight: 4,
    mood: 'stern',
    fits: openScore('late_win'),
    wordings: [
      '{mWhen} {mStage}, {mMin}분에 먹은 골을 아직 기억합니다. 이번에는 그 시간까지 끌고 갈 생각이 없습니다.',
      '{mMin}분이었죠. {mWhen} {mStage} 말입니다. 우리 선수들한테 이번 경기는 종료 휘슬까지라고 말해 뒀습니다.',
      '{mWhen} {mMin}분, {mMan}. 제 노트 첫 줄에 아직 적혀 있습니다.',
    ],
    replies: {
      calm: '기억해 주시니 고맙습니다. 저희는 이번에도 끝까지 뛰겠습니다.',
      bold: '그럼 이번에는 더 일찍 끝내 드리죠.',
      silent: '그날은 저희도 힘들었습니다. 경기장에서 뵙죠.',
    },
  },
  {
    id: 'rv_late_won',
    weight: 4,
    mood: 'pleased',
    fits: openScore('late_loss'),
    wordings: [
      '시계를 잘 보셔야 할 겁니다. {mWhen} {mStage}에는 {mMin}분이면 충분했거든요.',
      '{mWhen} {mStage}, {mMin}분에 갈렸죠. 저희는 원래 막판을 제일 좋아합니다.',
    ],
    replies: {
      calm: '덕분에 저희도 끝까지 버티는 훈련을 많이 했습니다.',
      bold: '이번에는 {mMin}분까지 갈 일도 없을 겁니다.',
      silent: '잊지 않고 있습니다. 그날 뵙겠습니다.',
    },
  },
  {
    id: 'rv_threw_away',
    weight: 4,
    mood: 'stern',
    fits: openScore('comeback'),
    wordings: [
      '앞서던 경기를 뒤집힌 건 오래 남습니다. {mWhen} {mStage} 말입니다. 이번에는 이기고 있어도 안 앉아 있겠습니다.',
      '{mWhen} {mStage}, 앞서고 있을 때는 이길 줄 알았습니다. 끝나고 전광판을 보니 {mScore}, 비싼 수업료였습니다.',
    ],
    replies: {
      calm: '저희도 그날은 가슴을 쓸어내렸습니다. 이번에도 쉽지 않겠죠.',
      bold: '먼저 넣으셔도 됩니다. 결과는 그날과 같을 겁니다.',
      silent: '좋은 경기였습니다. 이번에도 잘 부탁드립니다.',
    },
  },
  {
    id: 'rv_turned_us',
    weight: 4,
    mood: 'pleased',
    fits: openScore('collapse'),
    wordings: [
      '{mWhen} {mStage}에는 앞서고도 지셨죠. 이번에는 몇 골 차면 마음이 놓이시겠습니까?',
      '먼저 넣으셔도 괜찮습니다. {mWhen} {mStage}에 저희가 어떻게 했는지 아시잖습니까.',
    ],
    replies: {
      calm: '이번에는 몇 골을 앞서도 끝까지 서서 보겠습니다.',
      bold: '이번에는 따라올 틈도 안 드립니다.',
      silent: '그 경기는 복기를 끝냈습니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_was_thrashed',
    weight: 3,
    mood: 'angry',
    fits: openScore('heavy_win'),
    wordings: [
      '{mWhen} {mStage}, {mScore}. 그 스코어를 라커룸 문에 붙여 뒀습니다. 변명은 안 하겠습니다. 이번에 답하겠습니다.',
      '{mScore}. 저희 라커룸 문에 붙어 있는 숫자입니다. {mWhen} {mStage} 스코어죠. 이번 경기 뒤에 떼려고 합니다.',
    ],
    replies: {
      calm: '지나간 숫자입니다. 이번 경기도 0-0에서 시작하죠.',
      bold: '한 장 더 붙일 자리를 비워 두시죠.',
      silent: '그 마음 존중합니다. 준비 잘하십시오.',
    },
  },
  {
    id: 'rv_thrashed_us',
    weight: 3,
    mood: 'pleased',
    fits: openScore('heavy_loss'),
    wordings: [
      '{mWhen} {mStage} {mScore}, 그쪽 선수들은 잊었을지 궁금합니다. 저희는 그날 영상을 아직 교재로 씁니다.',
      '시간 되시면 {mWhen} {mStage} 영상을 다시 보시죠. {mScore}짜리 말입니다. 배울 게 많을 겁니다.',
    ],
    replies: {
      calm: '저희도 그 영상을 씁니다. 이유는 다르지만요.',
      bold: '이번 경기가 끝나면 그 영상, 지우고 싶어지실 겁니다.',
      silent: '저희가 못한 날이었습니다. 이번에 뵙겠습니다.',
    },
  },
  {
    id: 'rv_red_card',
    weight: 2,
    mood: 'neutral',
    fits: rivalMemory('red'),
    wordings: [
      '{mWhen} {mStage}에는 퇴장까지 나왔습니다. 이번에는 열한 명씩 끝까지 붙어 봅시다.',
      '퇴장이 나왔던 {mWhen} {mStage}처럼 되지는 맙시다. 카드 말고 축구로 이기고 싶습니다.',
    ],
    replies: {
      calm: '동감입니다. 선수들한테도 그렇게 말해 뒀습니다.',
      bold: '열한 명이든 열 명이든 이길 준비는 돼 있습니다.',
      silent: '저도 그러길 바랍니다.',
    },
  },
  {
    id: 'rv_was_knocked_out',
    weight: 4,
    mood: 'stern',
    fits: openScore('ko_win'),
    wordings: [
      '{mWhen} {mStage}에서 떨어진 건 저희였습니다. 그 빚, 아직 제 수첩에 적혀 있습니다.',
      '{mWhen} {mStage}, 거기서 저희 대회는 끝났죠. 갚을 빚이 있다는 걸 잊은 적은 없습니다.',
    ],
    replies: {
      calm: '올라가긴 했지만 편하게 본 적은 없습니다. 이번에도 똑같이 준비합니다.',
      bold: '갚으시려다 빚이 하나 더 늘 겁니다.',
      silent: '저희도 그 경기는 잊지 않고 있습니다.',
    },
  },
  {
    id: 'rv_knocked_us_out',
    weight: 4,
    mood: 'pleased',
    fits: openScore('ko_loss'),
    wordings: [
      '{mWhen} {mStage}에서 누가 올라갔는지는 굳이 안 쓰겠습니다. 이번에도 잘 부탁드립니다.',
      '{mStage}에서 먼저 짐을 싸셨죠. {mWhen} 일입니다. 저는 그날 경기를 가끔 다시 봅니다.',
    ],
    replies: {
      calm: '기억하고 있습니다. 이번에는 저희 차례면 좋겠네요.',
      bold: '그날 빚은 이번에 이자까지 쳐서 갚겠습니다.',
      silent: '그 경기는 인정합니다. 이번에 뵙죠.',
    },
  },
  {
    id: 'rv_lost_final',
    weight: 5,
    mood: 'troubled',
    fits: openScore('final_win'),
    wordings: [
      '{mWhen} {mStage}, 저는 시상대를 아래에서 올려다봤습니다. 이번 경기는 제가 먼저 연락하고 싶었습니다.',
      '트로피를 눈앞에서 놓친 게 {mWhen} {mStage}입니다. 이번에 {teamName}을 만난다고 하니 선수들이 훈련장에 먼저 나와 있더군요.',
    ],
    replies: {
      calm: '결승까지 오신 것도 대단했습니다. 이번에도 좋은 승부 하시죠.',
      bold: '그 트로피는 지금 저희 진열장에 있습니다. 보러 오셔도 됩니다.',
      silent: '그날 보여 주신 축구, 잊지 않고 있습니다.',
    },
  },
  {
    id: 'rv_won_final',
    weight: 5,
    mood: 'pleased',
    fits: openScore('final_loss'),
    wordings: [
      '{mWhen} {mStage} 이야기는 안 꺼내겠습니다. 트로피가 어디 있는지는 서로 아니까요.',
      '결승에서 지면 오래간다고들 하죠. {mWhen} {mStage}은 저희가 웃었습니다. 이번에도 그럴 생각입니다.',
    ],
    replies: {
      calm: '맞습니다. 그래서 저희는 이번 경기를 더 기다렸습니다.',
      bold: '그날은 그날이고, 이번에는 안 넘겨 드립니다.',
      silent: '그날은 저희가 졌습니다. 이번에 답하겠습니다.',
    },
  },
  {
    id: 'rv_took_our_target',
    weight: 3,
    mood: 'pleased',
    fits: rivalMemory('hijack'),
    wordings: [
      '{mWhen} 이적시장에서 {mMan} 선수를 저희가 먼저 데려왔죠. 이번에도 저희가 한발 빠를 겁니다.',
      '{mMan} 선수 일은 사과하지 않겠습니다. 시장은 원래 빠른 쪽이 이기니까요. 이번 경기도 그럴 겁니다.',
    ],
    replies: {
      calm: '시장은 시장이고 경기는 경기죠. 저희는 경기만 보겠습니다.',
      bold: '선수는 데려가셨어도 이번 경기는 못 가져가십니다.',
      silent: '지난 일입니다. 선수에게 안부나 전해 주십시오.',
    },
  },
  {
    id: 'rv_bought_our_man',
    weight: 3,
    mood: 'pleased',
    fits: rivalMemory('betrayal'),
    wordings: [
      '{mMan} 선수를 저희한테 파셨을 때 솔직히 놀랐습니다. 그 결정이 맞았는지 이번 경기에서 확인해 보시죠.',
      '{mWhen}에 {mMan} 선수를 저희한테 내주셨죠. 이번 경기에서 보시면 조금 아까우실 겁니다.',
    ],
    replies: {
      calm: '서로 웃으면서 도장 찍은 거래였습니다. 후회는 없습니다.',
      bold: '한 명 보냈다고 이번 경기까지 내준 건 아닙니다.',
      silent: '좋은 선수죠. 그 얘기는 거기까지만 하겠습니다.',
    },
  },
  {
    id: 'rv_run_his',
    weight: 3,
    mood: 'pleased',
    fits: (c) => c.run >= 2,
    wordings: [
      '저희가 {run}번 내리 이겼습니다. 전술판을 바꾸실지, 그대로 오실지 궁금하네요.',
      '{teamName}전 {run}연승입니다. 비결을 묻는 사람이 많은데, 이번 경기까지는 비밀입니다.',
    ],
    replies: {
      calm: '숫자는 언젠가 바뀝니다. 그날 보시죠.',
      bold: '그 연승, 이번에 끊어 드리겠습니다.',
      silent: '저희를 잘 읽으신 건 인정합니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_run_ours',
    weight: 3,
    mood: 'troubled',
    fits: (c) => c.run <= -2,
    wordings: [
      '{teamName}한테 {run}번 연달아 졌습니다. 비결이 있으면 좀 나눠 주시죠. 농담입니다. 이번에는 저희가 이깁니다.',
      '{teamName} 상대로 {run}연패입니다. 무슨 비결이 있는지 이번에는 꼭 알아내겠습니다.',
    ],
    replies: {
      calm: '비결이 있으면 저도 알고 싶습니다. 그날 뵙죠.',
      bold: '{run}번 이긴 팀이 한 번 더 이기는 게 그렇게 어렵겠습니까?',
      silent: '매번 까다로운 상대였습니다. 이번에도 그럴 겁니다.',
    },
  },
  {
    id: 'rv_record_up',
    weight: 2,
    mood: 'pleased',
    fits: (c) => c.p >= 3 && c.w * 2 > c.p,
    wordings: [
      '지금까지 {p}번 만나서 저희가 {w}번 이겼습니다. 이 숫자, 그쪽 선수들한테는 말하지 마십시오.',
      '맞대결 {rec}. 저희 쪽에서 본 기록입니다. 그쪽에서 읽으면 좀 다르겠네요.',
    ],
    replies: {
      calm: '저희도 세고 있습니다. 아직 셀 경기가 남았으니까요.',
      bold: '이번 경기 뒤에는 그 문자를 다시 쓰셔야 할 겁니다.',
      silent: '숫자는 맞습니다. 저희는 이번 경기만 보겠습니다.',
    },
  },
  {
    id: 'rv_record_down',
    weight: 2,
    mood: 'stern',
    fits: (c) => c.p >= 3 && c.l > c.w && c.l * 2 >= c.p,
    wordings: [
      '{p}경기 {rec}. {teamName}전 성적표는 제가 봐도 별로입니다. 이번에 고치겠습니다.',
      '{p}번 싸워서 {l}번 졌습니다. 인정할 건 인정해야죠. 이번 경기까지 인정할 생각은 없습니다.',
    ],
    replies: {
      calm: '쉬웠던 적은 한 번도 없습니다. 이번에도 준비 많이 했습니다.',
      bold: '패 칸에 한 줄 더 적으셔야 할 겁니다.',
      silent: '솔직하게 말씀해 주셔서 고맙습니다. 그날 뵙겠습니다.',
    },
  },
  {
    id: 'rv_record_level',
    weight: 2,
    mood: 'neutral',
    fits: (c) => c.p >= 3 && c.w === c.l && c.w >= 1,
    wordings: [
      '{p}번 만나 {rec}. 이렇게 딱 떨어지기도 어렵습니다. 이번에 지는 쪽은 한동안 조용히 있는 걸로 합시다.',
      '서로 {w}번씩 이겼습니다. 이번에 이긴 쪽은 말을 좀 길게 해도 되는 걸로 합시다.',
    ],
    replies: {
      calm: '좋습니다. 진 쪽은 듣기만 하는 걸로 하시죠.',
      bold: '그럼 조용히 들으실 준비부터 해 두십시오.',
      silent: '팽팽한 상대를 만나는 건 저도 반갑습니다.',
    },
  },
  {
    id: 'rv_prev_won',
    weight: 2,
    mood: 'pleased',
    fits: (c) => feud(c) && c.prev?.result === 'W',
    wordings: [
      '{pWhen} {pStage} {pScore}. 그 뒤로 뭐가 달라졌는지 솔직히 잘 모르겠습니다. 이번에 보여 주시죠.',
      '지난번에는 저희가 {pScore}로 이겼죠. 그 뒤로 {teamName}이 뭘 바꿨는지 아무리 봐도 모르겠습니다.',
    ],
    replies: {
      calm: '달라진 건 그날 직접 보시면 됩니다.',
      bold: '모르시면 그대로 계십시오. 그게 저희한테는 좋습니다.',
      silent: '저희도 그 경기를 다시 봤습니다. 뵙겠습니다.',
    },
  },
  {
    id: 'rv_prev_lost',
    weight: 2,
    mood: 'stern',
    fits: (c) => feud(c) && c.prev?.result === 'L' && c.run === -1,
    wordings: [
      '{pWhen} {pStage}에서 {pScore}로 졌습니다. 같은 상대한테 두 번 연달아 지는 건 안 좋아합니다.',
      '지난번 {pScore}, 훈련장 화이트보드 구석에 적어 놨습니다. 이번 경기 뒤에 지울 겁니다.',
    ],
    replies: {
      calm: '저희는 그 스코어를 벌써 잊었습니다. 이번 경기 준비로 바빠서요.',
      bold: '그 스코어, 한 번 더 보여 드리겠습니다.',
      silent: '지난번에는 운도 따랐습니다. 그날 뵙겠습니다.',
    },
  },
  {
    id: 'rv_prev_draw',
    weight: 2,
    mood: 'neutral',
    fits: (c) => feud(c) && c.prev?.result === 'D' && c.prev.isLeague,
    wordings: [
      '{pWhen} {pStage}는 {pScore}로 끝났죠. 아무도 못 웃은 날이었습니다. 이번에는 결판을 냅시다.',
      '{pScore} 무승부, 저도 그쪽도 반만 웃는 스코어였습니다. 이번에는 한 명만 웃겠네요.',
    ],
    replies: {
      calm: '비기는 것도 축구죠. 그래도 이번에는 이기고 싶습니다.',
      bold: '웃을 쪽은 이미 정해져 있습니다.',
      silent: '좋은 경기였습니다. 이번에도 기대하겠습니다.',
    },
  },
  {
    id: 'rv_title_duel',
    weight: 4,
    mood: 'stern',
    fits: (c) => c.duel === 'title',
    wordings: [
      '{hisRank}위가 {ourRank}위한테 문자 보냅니다. 우승 얘기는 이 경기 끝나고 합시다.',
      '승점 {gap}점 차입니다. 우승 얘기는 접어 두고 붙어 봅시다.',
    ],
    replies: {
      calm: '좋습니다. 저희는 하던 대로 하겠습니다.',
      bold: '우승 얘기는 저희끼리 하겠습니다. 끝나고 보시죠.',
      silent: '이런 경기에서 만나게 돼서 저도 반갑습니다.',
    },
  },
  {
    id: 'rv_title_run_in',
    weight: 5,
    mood: 'neutral',
    fits: (c) => c.duel === 'title' && c.left !== undefined && c.left >= 1 && c.left <= 6,
    wordings: [
      '이 경기가 끝나면 {left}경기 남습니다. 저는 벌써 잠을 설칩니다. 감독님은 어떠십니까?',
      '이거 치르고 나면 {left}경기입니다. 남은 것 중에 이게 제일 커서 잠이 잘 안 옵니다. 그쪽은 어떠십니까?',
    ],
    replies: {
      calm: '저는 잘 잡니다. 선수들을 믿어서요.',
      bold: '편히 주무십시오. 우승은 저희가 챙기겠습니다.',
      silent: '부담은 서로 같습니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_top4_duel',
    weight: 4,
    mood: 'stern',
    fits: (c) => c.duel === 'top4',
    wordings: [
      '4위 안쪽 자리는 넷뿐입니다. 저희는 {hisRank}위, 그쪽은 {ourRank}위. 이런 주가 제일 피곤합니다.',
      '하필 지금 {teamName}전입니다. 4위 안쪽 자리를 놓고 승점 {gap}점 차, 이런 경기가 제일 피곤합니다.',
    ],
    replies: {
      calm: '피곤한 건 서로 마찬가지입니다. 재미있게 해 봅시다.',
      bold: '경기가 끝나면 두 배로 피곤하실 겁니다.',
      silent: '4위 얘기는 경기장에서 하시죠.',
    },
  },
  {
    id: 'rv_looks_down',
    weight: 1,
    mood: 'neutral',
    fits: (c) =>
      feud(c) && c.next.kind === 'league' && c.hisRank !== undefined && c.ourRank !== undefined && c.ourRank - c.hisRank >= 5,
    wordings: [
      '저희는 {hisRank}위, {teamName}은 {ourRank}위죠. 그런데도 이 경기 날짜는 시즌 초부터 외우고 있었습니다.',
      '{ourRank}위라고 편하게 준비한 적은 없습니다. {teamName}전 날짜만큼은 안 보고도 외웁니다.',
    ],
    replies: {
      calm: '순위표보다 높게 봐 주시네요. 고맙습니다.',
      bold: '그날 순위표를 조금 바꿔 드리겠습니다.',
      silent: '저도 이 날짜는 기억하고 있었습니다.',
    },
  },
  {
    id: 'rv_looks_up',
    weight: 1,
    mood: 'neutral',
    fits: (c) => feud(c) && c.hisRank !== undefined && c.ourRank !== undefined && c.hisRank - c.ourRank >= 5,
    wordings: [
      '순위표를 보고 방심해 주시면 좋겠습니다. {hisRank}위 팀이 제일 무서울 때가 있거든요.',
      '{ourRank}위와 {hisRank}위. 다들 쉽게 말하겠지만 감독님은 안 그러실 걸로 압니다.',
    ],
    replies: {
      calm: '순위표는 덮어 두고 준비하겠습니다. 쉽게 본 적 없습니다.',
      bold: '방심은 안 합니다. 그래서 더 힘드실 겁니다.',
      silent: '조심해야 할 팀이라는 건 알고 있습니다.',
    },
  },
  {
    id: 'rv_cup_tie',
    weight: 2,
    mood: 'neutral',
    fits: isCupTie,
    wordings: [
      '{next}입니다. 한 번 지면 끝이니 서로 아끼지 맙시다.',
      '컵은 재경기가 없죠. {next}, 90분 안에 끝냅시다. 승부차기는 저도 싫습니다.',
      '{next}에서 뵙겠습니다. 리그는 지면 다음 주라도 있는데 컵은 그게 없네요.',
    ],
    replies: {
      calm: '저희도 90분에 다 쏟겠습니다. 좋은 경기 하시죠.',
      bold: '90분이면 넉넉합니다. 올라가는 건 저희니까요.',
      silent: '컵에서 뵙는 것도 반갑습니다.',
    },
  },
  {
    id: 'rv_final',
    weight: 5,
    mood: 'stern',
    fits: (c) => c.next.isFinal,
    wordings: [
      '{next}에서 뵙게 됐습니다. 여기까지 온 팀에게는 축하부터 하는 게 맞죠. 축하합니다. 트로피는 저희가 가져갑니다.',
      '{next}까지 오신 것, 축하합니다. 그런데 은메달이 어떻게 생겼는지 저는 별로 안 궁금합니다.',
    ],
    replies: {
      calm: '저도 축하드립니다. 시상대 앞에서 악수하시죠.',
      bold: '축하는 받겠습니다. 트로피는 못 드립니다.',
      silent: '여기까지 오신 것만으로도 대단하십니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_first_leg',
    weight: 4,
    mood: 'stern',
    fits: (c) => c.next.kind === 'ucl_knockout' && c.next.leg === 'first',
    wordings: [
      '1차전이라고 살살 하실 분은 아니죠? 저희도 {next}부터 전부 쏟겠습니다.',
      '두 경기짜리 승부입니다. 저는 첫 경기에서 끝내는 걸 좋아합니다.',
    ],
    replies: {
      calm: '두 경기니까 서두르지 않겠습니다.',
      bold: '2차전은 편하게 치르시게 해 드리죠. 포기한 마음으로요.',
      silent: '긴 승부네요. 잘 부탁드립니다.',
    },
  },
  {
    id: 'rv_second_leg_ahead',
    weight: 5,
    mood: 'neutral',
    fits: (c) => isSecondLeg(c) && (c.next.hisLead ?? 0) > 0,
    wordings: [
      '합계 {agg}골 앞서 있지만 저는 그런 걸 안 믿습니다. 2차전도 0-0이라고 생각하고 나갑니다.',
      '합계로 앞섰다고 좋아하다가 떨어진 팀을 많이 봤습니다. 그래서 선수들한테 {agg}골 얘기는 금지했습니다.',
    ],
    replies: {
      calm: '저희도 합계는 안 봅니다. 90분만 보겠습니다.',
      bold: '조심하시길 잘했습니다. 뒤집으러 갑니다.',
      silent: '1차전은 저희가 부족했습니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_second_leg_behind',
    weight: 5,
    mood: 'angry',
    fits: (c) => isSecondLeg(c) && (c.next.hisLead ?? 0) < 0,
    wordings: [
      '{agg}골을 내주고 시작하는 2차전입니다. 저희는 이 정도는 없는 셈 치고 나갑니다.',
      '{agg}골 차. 라커룸에 그 숫자만 크게 적어 놨습니다. 2차전은 다를 겁니다.',
    ],
    replies: {
      calm: '앞서 있다는 생각은 저희도 안 하고 있습니다.',
      bold: '끝나고 보면 {agg}골 차는 작아 보이실 겁니다.',
      silent: '안 끝났다는 건 저희도 압니다.',
    },
  },
  {
    id: 'rv_second_leg_level',
    weight: 5,
    mood: 'stern',
    fits: (c) => isSecondLeg(c) && c.next.hisLead === 0,
    wordings: [
      '1차전은 비겼죠. 이제 핑계 댈 경기도 안 남았습니다.',
      '합계는 원점입니다. 핑계 없이 2차전 한 경기로 정합시다. 저는 이런 게 편합니다.',
    ],
    replies: {
      calm: '원점이라 저희는 오히려 마음이 편합니다.',
      bold: '핑계는 그쪽이 준비하셔야 할 겁니다.',
      silent: '저희도 후회 없이 뛰겠습니다. 그날 뵙죠.',
    },
  },
  {
    id: 'rv_notebook',
    weight: 1,
    mood: 'neutral',
    fits: (c) => feud(c) && c.p >= 3,
    wordings: [
      '이기든 지든 {teamName}전이 끝나면 제 노트가 두 장씩 늘어납니다. 이번에도 많이 적어 가겠습니다.',
      '벌써 {p}번을 만났는데 {teamName} 선발 명단은 아직도 못 맞히겠습니다. 이번에도 노트만 몇 장 더 쓰겠네요.',
    ],
    replies: {
      calm: '저도 그쪽 경기를 보고 배웁니다.',
      bold: '노트를 새로 한 권 사 두시는 게 좋을 겁니다.',
      silent: '과찬입니다. 그날 뵙겠습니다.',
    },
  },
  {
    id: 'rv_old_foes',
    weight: 2,
    mood: 'stern',
    fits: (c) => c.stage === 3 && c.p >= 4,
    wordings: [
      '{p}번을 싸웠으면 정이 들 만도 한데 저는 아직입니다. 이번에도 봐드리는 건 없습니다.',
      '저희 라커룸에서는 {teamName} 이름만 나와도 조용해집니다. 정이 들어서 그런 건 아닙니다. 이번에도 봐드리지 않습니다.',
    ],
    replies: {
      calm: '정은 제가 먼저 들었나 봅니다. 잘 부탁드립니다.',
      bold: '다행이네요. 이기고 미안해할 일은 없겠습니다.',
      silent: '봐주실 필요 없습니다. 저희도 그럴 테니까요.',
    },
  },
  {
    id: 'rv_goals',
    weight: 1,
    mood: 'neutral',
    fits: (c) => feud(c) && isGoalFeast(c),
    wordings: [
      '지금까지 {p}경기에서 양쪽이 {goals}골을 넣었습니다. 보는 사람은 좋겠지만 저는 벤치에서 늙습니다.',
      '그동안 {p}번 만나서 {goals}골이 나왔습니다. 저는 벤치에서 늙어 가는데, 이번에는 또 몇 골일까요?',
    ],
    replies: {
      calm: '이번에는 조용한 경기로 하시죠. 물론 저희가 이기는 걸로요.',
      bold: '이번에도 골은 나올 겁니다. 한쪽 골문에서만요.',
      silent: '벤치에서 늙는 건 저도 마찬가지입니다.',
    },
  },
  {
    id: 'rv_first_meeting',
    weight: 3,
    mood: 'neutral',
    fits: (c) => c.counted && c.p === 0 && (c.next.kind === 'cup' || c.next.kind === 'ucl_knockout'),
    wordings: [
      '감독님과는 첫 경기네요. {next}에서 인사드리겠습니다. 첫인상은 세게 남기는 편입니다.',
      '처음 만나는데 하필 {next}입니다. 인사는 하겠지만 양보는 어렵겠습니다.',
    ],
    replies: {
      calm: '저도 반갑습니다. 인사는 좋은 경기로 대신하겠습니다.',
      bold: '인사는 짧게 하시죠. 금방 바빠지실 겁니다.',
      silent: '처음 뵙겠습니다. 잘 부탁드립니다.',
    },
  },
  {
    id: 'rv_paid_his',
    weight: 3,
    mood: 'neutral',
    fits: (c) => HURT_THEM.includes(c.memory) && c.isPaid === true,
    wordings: [
      '{mWhen} {mStage}, 그날은 그쪽이 웃었죠. 그 뒤에는 저희도 웃었고요. 이번에는 누가 웃을지 궁금하네요.',
      '{mWhen} {mStage} 빚은 그 뒤에 갚았습니다. 그런데 이상하게 아직도 그날이 먼저 생각납니다.',
    ],
    replies: {
      calm: '서로 주고받은 셈이네요. 이번에도 좋은 경기 하시죠.',
      bold: '그럼 이번에는 저희 차례네요. 또 웃으러 가겠습니다.',
      silent: '그날도, 그 뒤도 다 기억합니다. 경기장에서 뵙죠.',
    },
  },
  {
    id: 'rv_paid_ours',
    weight: 3,
    mood: 'neutral',
    fits: (c) => HURT_US.includes(c.memory) && c.isPaid === true,
    wordings: [
      '{mWhen} {mStage}에는 저희가 웃었는데, 그 뒤에 그쪽이 갚으셨죠. 계산은 끝났으니 이번부터 새로 시작입니다.',
      '{mWhen} {mStage} 얘기로 놀리려다가 그 뒤에 저희가 진 게 생각났습니다. 지난 일은 묻고 새로 시작합시다.',
    ],
    replies: {
      calm: '좋습니다. 저희도 지난 일은 접어 뒀습니다.',
      bold: '새로 시작해도 이기는 쪽은 안 바뀝니다.',
      silent: '네, 이번 경기만 생각하겠습니다.',
    },
  },
  {
    id: 'rv_cup_lineup',
    weight: 2,
    mood: 'stern',
    fits: isCupTie,
    wordings: [
      '컵 대회라고 쉬어 가실 분은 아니죠? {next}도 저희는 리그 경기처럼 준비하고 있습니다.',
      '리그 때문에 바쁘시겠지만 {next}도 잊지 마십시오. 저희는 여기서 떨어질 생각이 없습니다.',
    ],
    replies: {
      calm: '컵이라고 대충 준비한 적은 없습니다. 그날 보시면 압니다.',
      bold: '쉬는 건 떨어진 팀이 하는 겁니다. 저희는 바쁠 예정이고요.',
      silent: '저희도 똑같이 준비합니다. 경기장에서 뵙겠습니다.',
    },
  },
];

const isKeeper = (c: ExPhoneCase): boolean => c.ex.isGk;
const isAhead = (c: ExPhoneCase): boolean => c.after === undefined;
const isAttacker = (c: ExPhoneCase): boolean => c.ex.positionWord === '공격수' || c.ex.positionWord === '미드필더';

export const EX_PLAYER_SCRIPTS: ReadonlyArray<PhoneScript<ExPhoneCase, 'warm' | 'edgy'>> = [
  {
    id: 'ex_sold_regular',
    weight: 1,
    mood: 'neutral',
    fits: (c) => isAhead(c) && c.ex.via === 'sell' && c.ex.apps >= 20,
    wordings: [
      '감독님, {foe}에서 인사드립니다. {apps}경기를 뛴 {teamName} 반대편에 서려니 기분이 이상하네요.',
      '{teamName} 유니폼을 입고 {apps}경기를 뛰었습니다. 상대로 만나려니 아직 어색하네요. 그래도 봐드리지는 못합니다.',
    ],
    replies: {
      warm: '{apps}경기 동안 고마웠다. 끝나고 유니폼 한 벌 챙겨 줘라.',
      edgy: '네 버릇은 내가 제일 잘 안다. 선수들한테 다 일러 놨다.',
    },
  },
  {
    id: 'ex_scorer',
    weight: 3,
    mood: 'hopeful',
    fits: (c) => isAhead(c) && !c.ex.isGk && c.ex.goals >= 8,
    wordings: [
      '{teamName} 유니폼을 입고 {goals}골을 넣었습니다. 이번에는 {teamName} 골문을 노려야 하네요. 미리 말씀드립니다.',
      '제가 넣은 {goals}골, 아직 기억하시죠? 하나 더 보여 드리려고요. 이번에는 {foe} 유니폼을 입고요.',
    ],
    replies: {
      warm: '그 {goals}골, 나도 안 잊는다. 다치지 말고 뛰어라.',
      edgy: '네가 좋아하는 코스는 우리 골키퍼가 다 외웠다.',
    },
  },
  {
    id: 'ex_fee',
    weight: 2,
    mood: 'stern',
    fits: (c) => isAhead(c) && c.ex.via === 'sell' && (c.ex.feeM ?? 0) >= 15,
    wordings: [
      '저를 보내고 €{fee}M을 받으셨죠. 그 돈을 잘 쓰셨는지 이번 경기에서 보겠습니다.',
      '제 값이 €{fee}M이었습니다. 싸게 파신 건지 비싸게 파신 건지, 이번에 다시 매겨 주십시오.',
    ],
    replies: {
      warm: '값은 좋았지만 빈자리가 더 컸다. 잘 지내지?',
      edgy: '받을 만큼 받았다. 네 자리에 누가 서는지 보면 알 거다.',
    },
  },
  {
    id: 'ex_sold_early',
    weight: 2,
    mood: 'stern',
    fits: (c) => isAhead(c) && c.ex.via === 'sell' && c.ex.apps < 20,
    wordings: [
      '{apps}경기 뛰게 하고 보내셨죠. 짧았습니다. 제가 어떤 선수인지 이번에 마저 보여 드리겠습니다.',
      '{teamName}에서 {apps}경기. 이름을 외우시기도 전에 떠난 것 같습니다. 이번에는 외우시게 될 겁니다.',
    ],
    replies: {
      warm: '더 길게 봤어야 했다. 내 판단이 급했던 것 같다.',
      edgy: '{apps}경기면 충분히 봤다. 나머지는 경기장에서 보자.',
    },
  },
  {
    id: 'ex_released',
    weight: 2,
    mood: 'troubled',
    fits: (c) => isAhead(c) && c.ex.via === 'release',
    wordings: [
      '계약을 정리하자고 하셨던 날, 저는 짐을 십 분 만에 쌌습니다. 지금은 {foe}에서 다시 뛰고 있습니다.',
      '{gone} 방출 서류에 사인하고 나왔습니다. 이번 경기는 제가 제일 기다렸을 겁니다.',
    ],
    replies: {
      warm: '그날 말을 더 잘했어야 했다. 다시 뛰는 걸 보니 좋다.',
      edgy: '그때 판단은 지금도 같다. 경기로 바꿔 봐라.',
    },
  },
  {
    id: 'ex_released_regular',
    weight: 3,
    mood: 'troubled',
    fits: (c) => isAhead(c) && c.ex.via === 'release' && c.ex.apps >= 20,
    wordings: [
      '{apps}경기를 뛰고 방출됐습니다. 서운하지 않았다면 거짓말이죠. 이번 경기는 몸이 먼저 움직일 것 같습니다.',
      '{teamName}에서 {apps}경기를 뛰었습니다. 내보내실 때 그 숫자도 같이 보셨는지 궁금했습니다.',
    ],
    replies: {
      warm: '서운할 만했다. {apps}경기는 아무나 못 뛴다.',
      edgy: '서운한 건 알겠는데 이번 경기는 안 봐준다.',
    },
  },
  {
    id: 'ex_contract_up',
    weight: 1,
    mood: 'neutral',
    fits: (c) => isAhead(c) && c.ex.via === 'expire',
    wordings: [
      '계약이 끝나고 {teamName}을 나올 때 인사를 제대로 못 드린 게 아직 마음에 걸립니다. 경기 날 {foe} 유니폼을 입고 인사드리겠습니다.',
      '{gone} 계약이 끝나서 나왔습니다. 감독님, 경기 날 상대편 벤치 쪽에서 인사드리겠습니다.',
    ],
    replies: {
      warm: '인사는 지금 받으면 된다. 건강하게 뛰는 걸 보니 좋다.',
      edgy: '인사는 경기 끝나고 듣자. 그 전까지는 상대 선수다.',
    },
  },
  {
    id: 'ex_no_renewal',
    weight: 2,
    mood: 'stern',
    fits: (c) => isAhead(c) && c.ex.via === 'expire' && c.ex.apps >= 15 && isAttacker(c),
    wordings: [
      '{teamName}에서 {apps}경기를 뛰고 재계약은 없었죠. 섭섭한 건 이번에 골로 풀겠습니다.',
      '{apps}경기를 뛰었는데 새 계약서는 없었습니다. 따지려는 건 아닙니다. 이번에 골로 말씀드리려고요.',
    ],
    replies: {
      warm: '붙잡지 못한 건 내 책임이다. 좋은 경기 하자.',
      edgy: '섭섭하면 패스로 풀어라. 골은 안 된다.',
    },
  },
  {
    id: 'ex_academy_away',
    weight: 4,
    mood: 'neutral',
    fits: (c) => isAhead(c) && c.ex.homegrown && c.weAreHome && c.ex.vsApps === 0 && !c.ex.vsUnknown,
    wordings: [
      '유소년 때부터 입던 유니폼을 상대합니다. 원정 라커룸은 한 번도 안 들어가 봐서 길부터 여쭤봅니다.',
      '감독님, 저 이번에 원정 버스 타고 갑니다. 아카데미는 눈 감고도 찾는데 원정 라커룸은 어느 쪽인지 모르겠네요.',
    ],
    replies: {
      warm: '길은 내가 안내하마. 애들한테 인사도 하고 가라.',
      edgy: '복도 끝 왼쪽이다. 나올 때는 조용히 나오게 될 거다.',
    },
  },
  {
    id: 'ex_academy',
    weight: 3,
    mood: 'pleased',
    fits: (c) => isAhead(c) && c.ex.homegrown,
    wordings: [
      '아카데미에서 올라온 저를 감독님이 {apps}경기나 써 주셨습니다. 늘 감사하고 있습니다. 그래도 이번에는 이기고 싶습니다.',
      '처음 입은 프로 유니폼이 {teamName} 것이었습니다. 올려 주신 건 늘 고맙습니다. 그래도 이번에는 {foe} 유니폼을 입고 이기러 갑니다.',
    ],
    replies: {
      warm: '네가 잘해서 올라간 거다. 이번에도 네 축구 해라.',
      edgy: '고마우면 이번 한 경기만 살살 해라. 농담이다. 제대로 붙자.',
    },
  },
  {
    id: 'ex_trophy',
    weight: 4,
    mood: 'pleased',
    fits: (c) => isAhead(c) && c.ex.wonWithUs,
    wordings: [
      '같이 우승하고 찍은 사진, 저도 아직 가지고 있습니다. 이번 경기만 잠깐 넣어 두겠습니다.',
      '감독님이랑 트로피 들고 찍은 사진이 제 휴대폰 첫 화면입니다. 경기 날만 잠깐 넣어 두고 {foe} 선수로 뛰겠습니다.',
    ],
    replies: {
      warm: '그 사진은 나도 있다. 끝나고 한 장 더 찍자.',
      edgy: '잘 넣어 둬라. 이번에 이기는 사진은 우리가 찍는다.',
    },
  },
  {
    id: 'ex_keeper',
    weight: 3,
    mood: 'hopeful',
    fits: (c) => isAhead(c) && isKeeper(c),
    wordings: [
      '{teamName} 페널티킥 연습은 제가 다 받아 봤습니다. 누가 어디로 차는지 아직 압니다. 키커를 바꾸시죠.',
      '{apps}경기를 지킨 골문을 맞은편에서 봅니다. {teamName} 선수들이 어디로 차는지는 아직 다 외우고 있습니다.',
    ],
    replies: {
      warm: '역시 눈썰미가 좋다. 그래도 하나쯤은 먹어 줘라.',
      edgy: '알면 뭐 하냐. 알고도 못 막는 게 우리 공격이다.',
    },
  },
  {
    id: 'ex_defender',
    weight: 2,
    mood: 'stern',
    fits: (c) => isAhead(c) && c.ex.positionWord === '수비수' && c.ex.apps >= 10,
    wordings: [
      '{teamName} 공격수들 버릇은 훈련장에서 매일 봤습니다. 이번에는 진짜로 막아야 하네요.',
      '훈련 때마다 {teamName} 공격수들을 막던 게 저였습니다. 버릇까지 외우고 있으니 이번에도 막아 보겠습니다.',
    ],
    replies: {
      warm: '너만큼 잘 아는 수비수도 없지. 그래서 걱정이다.',
      edgy: '그사이에 버릇을 바꿔 놨다. 당황하지 마라.',
    },
  },
  {
    id: 'ex_assists',
    weight: 3,
    mood: 'hopeful',
    fits: (c) => isAhead(c) && !c.ex.isGk && c.ex.assists >= 6,
    wordings: [
      '제 패스가 {teamName} 골이 된 게 {assists}번입니다. 이번에는 {foe} 공격수들한테 주겠습니다.',
      '도움 {assists}개. {teamName}에서 제가 제일 아끼는 숫자입니다. 이번 경기에서는 남의 편에서 하나 더하겠습니다.',
    ],
    replies: {
      warm: '네 패스 받던 애들이 아직도 그 얘기를 한다.',
      edgy: '패스 길은 우리가 먼저 막는다. 네가 다니던 길이니까.',
    },
  },
  {
    id: 'ex_dry_striker',
    weight: 3,
    mood: 'troubled',
    fits: (c) => isAhead(c) && c.ex.positionWord === '공격수' && c.ex.goals <= 2 && c.ex.apps >= 8,
    wordings: [
      '{teamName}에서 {apps}경기 {goals}골. 제 기록이 마음에 안 드셨을 겁니다. 이번 경기에서 하나 채우겠습니다.',
      '공격수가 {apps}경기에 {goals}골이면 할 말이 없죠. 그래서 이번에는 말 대신 슛을 많이 하려고요.',
    ],
    replies: {
      warm: '골보다 네가 뛴 거리를 기억한다. 아프지 말고 뛰어라.',
      edgy: '넣고 싶으면 다른 경기에서 넣어라. 여기서는 안 된다.',
    },
  },
  {
    id: 'ex_scored_before',
    weight: 4,
    mood: 'hopeful',
    fits: (c) => isAhead(c) && !c.ex.isGk && !c.ex.vsUnknown && c.ex.vsGoals >= 1,
    wordings: [
      '옮긴 뒤로 {teamName} 상대로 {vsGoals}골입니다. 또 넣으면 문자부터 드리겠습니다.',
      '옛 팀 골문에 {vsGoals}골을 넣었습니다. 미안해야 하는데 발이 먼저 나가네요. 이번에도 넣으면 또 문자드리겠습니다.',
    ],
    replies: {
      warm: '문자는 언제든 해라. 골은 적당히 넣고.',
      edgy: '이번에는 문자 보낼 일이 없게 해 주마.',
    },
  },
  {
    id: 'ex_long_stay',
    weight: 3,
    mood: 'neutral',
    fits: (c) => isAhead(c) && c.ex.seasons >= 2,
    wordings: [
      '{seasons}시즌을 뛰었더니 감독님 전술판 글씨체까지 눈에 익습니다. 벤치 앞을 지나가도 엿보지는 않겠습니다.',
      '{teamName}에서 {seasons}시즌이었습니다. 습관처럼 그쪽 벤치로 가서 전술판을 들여다봐도 놀라지 마세요.',
    ],
    replies: {
      warm: '봐도 된다. 어차피 알아볼 사람은 너뿐이다.',
      edgy: '전술판은 다 지웠다. 이번에는 네가 모르는 걸로 간다.',
    },
  },
  {
    id: 'ex_knockout',
    weight: 4,
    mood: 'troubled',
    fits: (c) => isAhead(c) && c.isKnockout && !c.isFinal,
    wordings: [
      '{next}, 한 팀만 올라가는 자리라 길게 말씀드리기가 어렵네요. 그래도 감독님께 인사는 드리고 싶었습니다.',
      '{next}입니다. {teamName}에서 뛴 {apps}경기는 고맙고요, 이번 한 번은 제가 올라가겠습니다.',
    ],
    replies: {
      warm: '누가 올라가든 네 경기는 지켜보마.',
      edgy: '인사는 받았다. 올라가는 건 우리다.',
    },
  },
  {
    id: 'ex_just_left',
    weight: 3,
    mood: 'neutral',
    fits: (c) => isAhead(c) && c.ex.leftWhen === '이번 시즌 도중' && c.ex.vsApps === 0 && !c.ex.vsUnknown,
    wordings: [
      '이번 시즌에 같은 라커룸을 썼는데 벌써 상대네요. 제 사물함은 누가 씁니까?',
      '시즌 중에 유니폼을 갈아입고 벌써 {teamName}을 만나네요. 제 사물함 이름표, 설마 아직 붙어 있는 건 아니죠?',
    ],
    replies: {
      warm: '새 주인이 잘 쓰고 있다. 네가 한 낙서는 그대로 뒀다.',
      edgy: '이름표는 떠난 날 바로 뗐다. 뒤돌아볼 것 없다.',
    },
  },
  {
    id: 'ex_after_goal',
    weight: 5,
    mood: 'neutral',
    fits: (c) => c.after !== undefined && c.after.goals >= 1 && c.ex.attitude === 'respect',
    wordings: [
      '골 넣고 좋아하다가 {teamName} 팬들이 보여서 두 손을 들었습니다. 기분 나쁘셨던 건 아니죠?',
      '오늘 {scored}골, 세리머니는 짧게 했습니다. {teamName}에서 {apps}경기를 뛰었는데 그 정도는 해야죠.',
    ],
    replies: {
      warm: '속은 쓰린데 잘 넣었다. 축하한다.',
      edgy: '다시 만나면 골대가 어디 있는지도 안 보이게 해 주마.',
    },
  },
  {
    id: 'ex_after_beaten',
    weight: 4,
    mood: 'troubled',
    fits: (c) => c.after !== undefined && c.after.result === 'L' && c.after.goals === 0 && c.after.minutes >= 45,
    wordings: [
      '오늘은 제가 졌습니다. {teamName} 유니폼을 입었을 때가 이기기는 더 쉬웠네요.',
      '{score}. 상대로 만나 보니 {teamName}이 왜 까다로운지 알겠습니다. 안에 있을 때는 몰랐습니다.',
    ],
    replies: {
      warm: '져도 너는 잘했다. 고개 들고 가라.',
      edgy: '오늘 본 게 지금 우리 팀이다. 잘 기억해 둬라.',
    },
  },
  {
    id: 'ex_after_win',
    weight: 4,
    mood: 'pleased',
    fits: (c) => c.after !== undefined && c.after.result === 'W' && c.after.minutes >= 45,
    wordings: [
      '이기고 나니 먼저 생각난 게 감독님이었습니다. 놀리는 건 아닙니다. 조금은 맞고요.',
      '{score}. {teamName}에서 배운 걸 {teamName}한테 썼습니다. 죄송하고 감사합니다.',
    ],
    replies: {
      warm: '오늘은 너희가 더 잘했다. 마음껏 좋아해라.',
      edgy: '이겼다고 문자까지 보내냐. 기억해 두겠다.',
    },
  },
  {
    id: 'ex_final',
    weight: 5,
    mood: 'troubled',
    fits: (c) => isAhead(c) && c.isFinal,
    wordings: [
      '{next}에서 {teamName}을 만나다니요. 트로피는 하나라 더 말씀드리기가 어렵네요. 그래도 인사는 드리고 싶었습니다.',
      '{next}입니다. {teamName}에서 뛴 {apps}경기는 고맙고요, 이번 트로피는 제가 들겠습니다.',
    ],
    replies: {
      warm: '누가 들든 네 경기는 지켜보마.',
      edgy: '인사는 받았다. 트로피는 우리가 든다.',
    },
  },
  {
    id: 'ex_after_goal_loud',
    weight: 5,
    mood: 'pleased',
    fits: (c) => c.after !== undefined && c.after.goals >= 1 && c.ex.attitude === 'provoke',
    wordings: [
      '골 넣고 {teamName} 팬들 앞에 좀 오래 서 있었습니다. 참으려고 했는데 잘 안 되더라고요.',
      '오늘 {scored}골입니다. 세리머니가 길었던 건 저도 압니다. {teamName}에 보여 드리고 싶었거든요.',
    ],
    replies: {
      warm: '속은 쓰려도 보여 줄 만했다. 다치지 말고 뛰어라.',
      edgy: '실컷 좋아해 둬라. 다시 만나면 그럴 일 없다.',
    },
  },
];

const eve = (c: PressPhoneCase): boolean => c.topic === 'rival_eve';
const ko = (c: PressPhoneCase): boolean => c.topic === 'knockout';
const koSecond = (c: PressPhoneCase): boolean => ko(c) && c.next?.leg === 'second';

export const PRESS_SCRIPTS: ReadonlyArray<PhoneScript<PressPhoneCase, RivalStance>> = [
  {
    id: 'pr_win_face',
    weight: 1,
    mood: 'neutral',
    fits: (c) => c.topic === 'win_run',
    wordings: [
      '리그 {n}연승입니다. 그런데 표정이 그대로시네요. 이유가 있습니까?',
      '리그 {n}연승 중인데 웃는 사진이 한 장도 없습니다. 언제쯤 웃으실 겁니까?',
    ],
    replies: {
      calm: '다음 상대 영상을 벌써 봤거든요. 웃을 시간이 없습니다.',
      bold: '아직 절반도 안 보여 드렸습니다. 다 보여 드리면 웃겠습니다.',
      silent: '선수들이 웃으면 됩니다. 저는 괜찮습니다.',
    },
  },
  {
    id: 'pr_win_hardest',
    weight: 1,
    mood: 'neutral',
    fits: (c) => c.topic === 'win_run',
    wordings: [
      '리그 {n}경기를 내리 이겼습니다. 어느 경기가 제일 어려웠습니까?',
      '리그 {n}연승 중에 다시 하기 싫은 경기를 하나만 골라 주시죠.',
    ],
    replies: {
      calm: '전부요. 쉬웠으면 목이 이렇게 쉬지 않았을 겁니다.',
      bold: '그 질문은 저희한테 진 팀들에게 하시는 게 빠릅니다.',
      silent: '지난 경기는 다 잊었습니다. 다음 경기가 제일 어렵습니다.',
    },
  },
  {
    id: 'pr_win_habit',
    weight: 1,
    mood: 'hopeful',
    fits: (c) => c.topic === 'win_run',
    wordings: [
      '리그 {n}연승입니다. 이길 때는 양말도 안 바꾼다는 감독이 있던데, 감독님도 안 바꾸는 게 있습니까?',
      '리그 연승이 {n}경기째입니다. 선수들이 지키는 징크스가 있습니까?',
    ],
    replies: {
      calm: '훈련 시작 시간요. 이기든 지든 똑같습니다.',
      bold: '이기는 습관요. 그건 앞으로도 안 바꿉니다.',
      silent: '말하면 깨진다고 해서요. 비밀로 하겠습니다.',
    },
  },
  {
    id: 'pr_win_long',
    weight: 2,
    mood: 'hopeful',
    fits: (c) => c.topic === 'win_run' && c.run >= 6,
    wordings: [
      '리그 {n}연승이면 상대 팀들이 이제 {teamName} 영상만 연구합니다. 꺼낼 카드가 더 있습니까?',
      '리그 연승이 {n}경기째입니다. 이제 다들 {teamName}을 막는 법만 연구합니다. 안 꺼낸 카드가 남아 있습니까?',
    ],
    replies: {
      calm: '카드는 선수들이 훈련에서 매일 만듭니다.',
      bold: '연구하라고 하세요. 알아도 못 막습니다.',
      silent: '있어도 여기서는 말 못 하죠.',
    },
  },
  {
    id: 'pr_slump_words',
    weight: 1,
    mood: 'stern',
    fits: (c) => c.topic === 'slump',
    wordings: [
      '리그 {n}연패입니다. 라커룸에서 제일 먼저 하신 말씀이 뭡니까?',
      '리그 {n}연패입니다. 선수들 앞에서 뭐라고 하셨는지 들려주시죠.',
    ],
    replies: {
      calm: '밥은 먹자고 했습니다. 나머지는 훈련장에서 하자고요.',
      bold: '책임은 제가 진다고 선수들한테 말했습니다. 다음 경기는 이깁니다.',
      silent: '라커룸 얘기는 라커룸에 두겠습니다.',
    },
  },
  {
    id: 'pr_slump_lineup',
    weight: 1,
    mood: 'stern',
    fits: (c) => c.topic === 'slump',
    wordings: [
      '리그 {n}연패 동안 선수 기용을 두고 말이 많습니다. 바꿀 생각이 있습니까?',
      '리그 연패가 {n}경기째입니다. 다음 명단에서 빠질 선수가 있습니까?',
    ],
    replies: {
      calm: '기록을 보고 정합니다. 목소리 크기로는 안 정합니다.',
      bold: '명단은 제가 정합니다. 욕도 제가 먹고요.',
      silent: '명단은 선수들이 먼저 들어야죠.',
    },
  },
  {
    id: 'pr_slump_fix',
    weight: 2,
    mood: 'troubled',
    fits: (c) => c.topic === 'slump' && c.next?.kind === 'league',
    wordings: [
      '순위가 {rank}위입니다. 리그 {n}연패를 끊을 방법을 하나만 꼽는다면요?',
      '리그 {n}연패 다음이 {foe}전입니다. 여기서 끊을 수 있습니까?',
    ],
    replies: {
      calm: '실점부터 줄이겠습니다. 하나씩 하죠.',
      bold: '{foe}를 이기면 됩니다. 다른 방법은 없습니다.',
      silent: '말로 끊기는 연패는 없더라고요.',
    },
  },
  {
    id: 'pr_window_in',
    weight: 2,
    mood: 'neutral',
    fits: (c) => c.topic === 'window' && c.deal === 'in',
    wordings: [
      '{who} 선수를 €{fee}M에 데려왔습니다. 그만한 값을 할 거라고 보십니까?',
      '€{fee}M짜리 {who} 선수가 왔습니다. 그 돈이 아깝지 않으십니까?',
    ],
    replies: {
      calm: '값은 시장이 정했고, 잘 쓰는 건 제 일입니다.',
      bold: '시즌이 끝나면 싸게 샀다고 쓰시게 될 겁니다.',
      silent: '온 지 얼마 안 된 선수입니다. 지켜봐 주시죠.',
    },
  },
  {
    id: 'pr_window_out',
    weight: 2,
    mood: 'stern',
    fits: (c) => c.topic === 'window' && c.deal === 'out',
    wordings: [
      '{who} 선수를 €{fee}M에 보냈습니다. 그 자리는 누가 메웁니까?',
      '{who} 선수가 €{fee}M에 떠났습니다. 빈자리가 커 보이는데 괜찮겠습니까?',
    ],
    replies: {
      calm: '한 명이 메우는 자리가 아닙니다. 여럿이 나눠 뛰면 됩니다.',
      bold: '두고 보시죠. 아쉬워할 틈도 없을 겁니다.',
      silent: '떠난 선수의 앞날을 응원합니다. 그 말만 하겠습니다.',
    },
  },
  {
    id: 'pr_eve_numbers',
    weight: 2,
    mood: 'neutral',
    fits: (c) => eve(c) && c.stage === 3,
    wordings: [
      '{foe}와 {p}번 만나 {ourRec}입니다. 이번 경기는 어떤 숫자를 바라십니까?',
      '{foe}전 {ourRec}입니다. 이번에 보태고 싶은 숫자는 뭡니까?',
    ],
    replies: {
      calm: '3점요. 저는 그 숫자만 봅니다.',
      bold: '승 칸에 하나 더하시면 됩니다.',
      silent: '숫자 얘기는 끝나고 하겠습니다.',
    },
  },
  {
    id: 'pr_eve_familiar',
    weight: 1,
    mood: 'neutral',
    fits: (c) => eve(c) && c.stage === 3 && c.met >= 3,
    wordings: [
      '{foe}와 벌써 {p}번 만났습니다. 이제 서로 다 아는 사이 아닙니까?',
      '또 {foe}입니다. 서로 속속들이 아는 사이일 텐데, 새로 준비할 게 남아 있습니까?',
    ],
    replies: {
      calm: '아는 만큼 더 어렵습니다. 저쪽도 똑같겠죠.',
      bold: '저희는 다 압니다. 저쪽이 저희를 아는지는 모르겠네요.',
      silent: '아는 척하다가 당한 적이 있어서 조심하겠습니다.',
    },
  },
  {
    id: 'pr_eve_title',
    weight: 4,
    mood: 'hopeful',
    fits: (c) => eve(c) && c.duel === 'title',
    wordings: [
      '승점 {gap}점 차로 {foe}를 만납니다. 우승이 걸렸다고 봐도 됩니까?',
      '{rank}위와 {foeRank}위가 만납니다. 이긴 쪽이 우승한다고 써도 되겠습니까?',
    ],
    replies: {
      calm: '승점 3점이 걸렸습니다. 다른 경기와 똑같습니다.',
      bold: '네, 그렇게 쓰세요. 그리고 저희가 이깁니다.',
      silent: '경기 전에 우승 얘기를 하면 꼭 탈이 나더라고요.',
    },
  },
  {
    id: 'pr_eve_top4',
    weight: 3,
    mood: 'neutral',
    fits: (c) => eve(c) && c.duel === 'top4',
    wordings: [
      '{rank}위와 {foeRank}위의 맞대결입니다. 비겨도 괜찮습니까?',
      '승점 {gap}점 차, 4위 안쪽 자리를 놓고 {foe}를 만납니다. 비기면 만족하시겠습니까?',
    ],
    replies: {
      calm: '비기면 반쪽입니다. 그래도 지는 것보다는 낫죠.',
      bold: '비기려고 준비하는 감독은 없습니다. 이기러 갑니다.',
      silent: '경기가 시작되면 판단하겠습니다.',
    },
  },
  {
    id: 'pr_small_foretold',
    weight: 1,
    mood: 'pleased',
    fits: (c) => c.topic === 'small_club' && (c.season === 1 || (c.lastRank !== undefined && c.lastRank > 4)),
    wordings: [
      '시즌 전에 {teamName}의 {rank}위를 말한 사람은 못 봤습니다. 감독님은 알고 계셨습니까?',
      '{teamName}이 {rank}위입니다. 제 예상 기사는 이미 지웠습니다. 감독님 예상은 몇 위였습니까?',
    ],
    replies: {
      calm: '저도 몰랐습니다. 매일 조금씩 나아지는 건 보고 있었죠.',
      bold: '저는 알고 있었습니다. 아무도 안 물어봤을 뿐이죠.',
      silent: '시즌이 아직 안 끝났습니다. 끝나면 다시 물어봐 주세요.',
    },
  },
  {
    id: 'pr_small_keep',
    weight: 1,
    mood: 'neutral',
    fits: (c) => c.topic === 'small_club',
    wordings: [
      '구단 크기로 줄을 세우면 한참 아래인데 순위표는 {rank}위입니다. 이 자리, 지킬 수 있습니까?',
      '{rank}위에 작은 구단이 있습니다. 큰 구단들이 곧 따라올 텐데 버틸 수 있겠습니까?',
    ],
    replies: {
      calm: '지키려고 하면 떨어집니다. 하던 대로 하겠습니다.',
      bold: '순위표는 구단 크기를 안 봅니다. 지킬 수 있습니다.',
      silent: '순위표는 마지막 날에 보겠습니다.',
    },
  },
  {
    id: 'pr_youth_goal',
    weight: 1,
    mood: 'pleased',
    fits: (c) => c.topic === 'youth' && (c.youth?.goals ?? 0) >= 1,
    wordings: [
      '아카데미 출신 {who} 선수가 {goals}골을 넣었습니다. 솔직히 놀라셨습니까?',
      '{age}살 {who} 선수가 오늘 {goals}골입니다. 이 나이에 이 정도일 줄 아셨습니까?',
    ],
    replies: {
      calm: '훈련에서 매일 보던 겁니다. 놀란 건 기자분들이죠.',
      bold: '이제 시작입니다. 이름을 외워 두시는 게 좋을 겁니다.',
      silent: '칭찬은 제가 따로 하겠습니다. 아직 어린 선수입니다.',
    },
  },
  {
    id: 'pr_youth_mom',
    weight: 2,
    mood: 'pleased',
    fits: (c) => c.topic === 'youth' && c.youth?.isMom === true,
    wordings: [
      '아카데미에서 올라온 {who} 선수가 경기 최우수 선수로 뽑혔습니다. 다음 경기도 나옵니까?',
      '{age}살 {who} 선수가 오늘 제일 잘했습니다. 이제 붙박이로 봐도 됩니까?',
    ],
    replies: {
      calm: '훈련을 보고 정합니다. 누구든 똑같습니다.',
      bold: '지금 빼면 제가 이상한 감독이죠.',
      silent: '본인한테 먼저 말해 줘야죠. 기사로 알게 할 수는 없습니다.',
    },
  },
  {
    id: 'pr_title_lead',
    weight: 2,
    mood: 'hopeful',
    fits: (c) => c.topic === 'title' && c.rank === 1,
    wordings: [
      '{left}경기 남기고 선두입니다. 2위와 {gap}점 차, 우승 생각에 잠은 오십니까?',
      '선두입니다. 2위와 {gap}점 차에 {left}경기가 남았습니다. 우승 얘기가 여기저기서 나오는데 잠은 잘 주무십니까?',
    ],
    replies: {
      calm: '알람 두 개 맞춰 놓고 잡니다. 똑같습니다.',
      bold: '잘 잡니다. 우승 얘기도 마음껏 쓰세요. 불안한 건 쫓아오는 쪽이겠죠.',
      silent: '그 얘기는 {left}경기 뒤에 하겠습니다.',
    },
  },
  {
    id: 'pr_title_chase',
    weight: 2,
    mood: 'neutral',
    fits: (c) => c.topic === 'title' && c.rank > 1,
    wordings: [
      '선두와 {gap}점 차, 남은 경기는 {left}경기입니다. 역전이 됩니까?',
      '{left}경기에 {gap}점입니다. 산수로는 되는데, 감독님 계산으로도 됩니까?',
    ],
    replies: {
      calm: '저희가 이기고 기다려야죠. 순서는 그겁니다.',
      bold: '됩니다. 선두가 먼저 미끄러질 겁니다.',
      silent: '계산은 팬들이 더 빠르십니다.',
    },
  },
  {
    id: 'pr_title_level',
    weight: 3,
    mood: 'hopeful',
    fits: (c) => c.topic === 'title' && c.rank <= 2 && c.gap === 0,
    wordings: [
      '{left}경기를 남기고 1위와 2위의 승점이 같습니다. 득실 차까지 계산하고 계십니까?',
      '승점이 똑같습니다. 남은 {left}경기, 득실 차로 갈릴 수도 있다고 보십니까?',
    ],
    replies: {
      calm: '득실 차는 이기다 보면 따라옵니다.',
      bold: '득실 차까지 안 갑니다. 그 전에 끝냅니다.',
      silent: '계산기는 코치가 들고 있습니다.',
    },
  },
  {
    id: 'pr_ko_first',
    weight: 2,
    mood: 'neutral',
    fits: (c) => ko(c) && c.next?.leg === 'first',
    wordings: [
      '{next}입니다. 2차전이 있으니 아끼는 선수가 있을까요?',
      '{next} 상대는 {foe}입니다. 2차전까지 생각하면 힘을 나눠 써야 합니까?',
    ],
    replies: {
      calm: '길게 보는 승부입니다. 몸 상태부터 보겠습니다.',
      bold: '아낄 건 없습니다. 첫 경기에서 끝낼 생각으로 나갑니다.',
      silent: '{foe}도 궁금해할 테니 비밀입니다.',
    },
  },
  {
    id: 'pr_ko_ahead',
    weight: 2,
    mood: 'neutral',
    fits: (c) => koSecond(c) && (c.next?.ourLead ?? 0) > 0,
    wordings: [
      '합계 {agg}골 앞선 채로 {next}입니다. 지키는 경기를 하실 겁니까?',
      '1차전에서 벌어 둔 {agg}골이 있습니다. 2차전은 수비부터 하십니까?',
    ],
    replies: {
      calm: '서두를 건 없습니다. 상대가 먼저 나와야 하니까요.',
      bold: '지키다가 뒤집힌 팀을 많이 봤습니다. 더 넣으러 갑니다.',
      silent: '작전을 물으시면 곤란합니다.',
    },
  },
  {
    id: 'pr_ko_behind',
    weight: 2,
    mood: 'troubled',
    fits: (c) => koSecond(c) && (c.next?.ourLead ?? 0) < 0,
    wordings: [
      '{agg}골을 뒤집어야 합니다. 선수들에게 뭐라고 하셨습니까?',
      '{agg}골을 내주고 시작하는 2차전입니다. 아직 가능하다고 보십니까?',
    ],
    replies: {
      calm: '한 골부터 넣으면 됩니다. 나머지는 그다음입니다.',
      bold: '올라갑니다. 선수들한테도 그렇게 말해 뒀습니다.',
      silent: '그 얘기는 경기가 끝나고 해 드리겠습니다.',
    },
  },
  {
    id: 'pr_ko_level',
    weight: 2,
    mood: 'neutral',
    fits: (c) => koSecond(c) && c.next?.ourLead === 0,
    wordings: [
      '1차전은 비겼습니다. {next} 한 경기로 정해지는데, 승부차기까지 준비하셨습니까?',
      '합계가 원점입니다. {foe}를 상대로 먼저 넣는 게 답입니까, 안 먹는 게 답입니까?',
    ],
    replies: {
      calm: '다 준비했습니다. 90분은 길고, 그 뒤도 있으니까요.',
      bold: '먼저 넣고 또 넣겠습니다. 그게 제일 쉽습니다.',
      silent: '답은 경기장에서 보여 드리겠습니다.',
    },
  },
  {
    id: 'pr_ko_final',
    weight: 5,
    mood: 'hopeful',
    fits: (c) => ko(c) && c.next?.isFinal === true,
    wordings: [
      '{next}입니다. 한 경기로 끝나는데, 선발은 벌써 정하셨습니까?',
      '{next}에서 {foe}를 만납니다. 이런 경기는 선발을 언제 정하십니까?',
    ],
    replies: {
      calm: '평소랑 똑같이 정합니다. 결승이라고 다르지 않습니다.',
      bold: '트로피 들 사람까지 정해 놨습니다.',
      silent: '상대 감독도 이 기사를 볼 테니 참겠습니다.',
    },
  },
  {
    id: 'pr_ko_cup',
    weight: 2,
    mood: 'neutral',
    fits: (c) => ko(c) && c.next?.kind === 'cup' && !c.next.isFinal,
    wordings: [
      '{next}, 지면 그대로 탈락입니다. 리그도 있는데 주전을 다 쓰실 겁니까?',
      '{next} 상대가 {foe}입니다. 리그와 컵, 하나만 고르라면요?',
    ],
    replies: {
      calm: '둘 다 챙겨야죠. 몸 상태를 먼저 보겠습니다.',
      bold: '컵도 들려고 나왔습니다. 둘 다 갑니다.',
      silent: '명단을 보시면 제 생각을 아실 겁니다.',
    },
  },
  {
    id: 'pr_ko_trophy',
    weight: 5,
    mood: 'pleased',
    fits: (c) => ko(c) && c.next?.isFinal === true,
    wordings: [
      '{next}입니다. 입장할 때 트로피 옆을 지나가는데, 만지실 겁니까, 피하실 겁니까?',
      '{next}에서 {foe}를 만납니다. 경기 전에 트로피를 만지면 진다는 말, 믿으십니까?',
    ],
    replies: {
      calm: '트로피가 옆에 있는지도 모르고 지나갈 것 같습니다.',
      bold: '끝나고 실컷 만질 텐데 미리 만질 이유가 없죠.',
      silent: '앞만 보고 걷겠습니다. 그 얘기는 거기까지만요.',
    },
  },
];

/** One more text after the match, from somebody who had written before it */
export interface PhoneFollowUpScript<C> {
  id: string;
  /** the more it says about this very match, the earlier it is taken */
  weight: 1 | 2 | 3;
  mood: PhoneMood;
  fits: (c: C) => boolean;
  text: string;
}

export interface RivalAfterCase {
  /** his result */
  result: 'W' | 'D' | 'L';
  /** what we had answered; 'none' when the text was left alone */
  stance: RivalStance | 'none';
  margin: number;
  goalless: boolean;
  /** the goal that decided it came at 85' or later */
  isLate: boolean;
  /** the match settled a knockout tie: his side of it */
  tie?: 'through' | 'out' | 'cup';
  /** goals between the two over that whole tie, both legs; missing when the first leg is not known */
  tieMargin?: number;
}

/** A second leg can be won and the tie lost: then the score alone is no reason to smile or to sulk */
const isWholeStory = (c: RivalAfterCase): boolean =>
  c.tie === undefined || c.tie === 'cup' || c.result === (c.tie === 'through' ? 'W' : 'L');
const rivalAfter =
  (result: RivalAfterCase['result'], ...stances: RivalAfterCase['stance'][]) =>
  (c: RivalAfterCase): boolean =>
    c.result === result && isWholeStory(c) && (stances.length === 0 || stances.includes(c.stance));
/** He got past us by a goal, or on penalties */
const wentCloseThrough = (c: RivalAfterCase): boolean => c.tie === 'through' && c.tieMargin !== undefined && c.tieMargin <= 1;
const wentEasilyThrough = (c: RivalAfterCase): boolean => c.tie === 'through' && (c.tieMargin ?? 0) >= 2;

export const RIVAL_FOLLOW_UPS: ReadonlyArray<PhoneFollowUpScript<RivalAfterCase>> = [
  { id: 'rf_won_bold_1', weight: 1, mood: 'pleased', fits: rivalAfter('W', 'bold'), text: '문자는 그쪽이 세게 쓰셨고 스코어는 저희가 썼네요. {score}입니다.' },
  { id: 'rf_won_bold_2', weight: 1, mood: 'pleased', fits: rivalAfter('W', 'bold'), text: '그렇게 나오실 줄 알고 더 준비했습니다. {score}, 잘 받아 갑니다.' },
  { id: 'rf_won_calm_1', weight: 1, mood: 'neutral', fits: rivalAfter('W', 'calm'), text: '여유 있는 답장이라 오히려 긴장했습니다. {score}, 오늘은 저희가 웃네요.' },
  { id: 'rf_won_calm_2', weight: 1, mood: 'neutral', fits: (c) => rivalAfter('W', 'calm')(c) && c.margin === 1, text: '{score}. 한 골 차라 끝날 때까지 못 앉았습니다. 수고하셨습니다.' },
  { id: 'rf_won_silent', weight: 1, mood: 'pleased', fits: rivalAfter('W', 'silent'), text: '답장은 짧으셨는데 경기는 길더군요. {score}, 저희가 가져갑니다.' },
  { id: 'rf_won_none', weight: 1, mood: 'pleased', fits: rivalAfter('W', 'none'), text: '답장 기다리다가 경기가 끝났습니다. {score}, 답은 그걸로 알겠습니다.' },
  { id: 'rf_won_heavy', weight: 2, mood: 'neutral', fits: (c) => rivalAfter('W')(c) && c.margin >= 3, text: '{score}까지는 저도 생각 못 했습니다. 더 쓰면 놀리는 것 같으니 여기까지만 하겠습니다.' },
  { id: 'rf_won_late', weight: 2, mood: 'pleased', fits: (c) => rivalAfter('W')(c) && c.isLate, text: '{late}분이었습니다. 저도 그 시간에 들어갈 줄은 몰랐습니다. 잘 싸우셨습니다.' },
  { id: 'rf_through', weight: 3, mood: 'pleased', fits: (c) => c.tie === 'through', text: '저희가 올라갑니다. {teamName}을 넘었으니 어디 가서 쉽게 지면 안 되겠죠.' },
  { id: 'rf_cup_won', weight: 3, mood: 'pleased', fits: (c) => c.tie === 'cup' && c.result === 'W', text: '트로피는 저희가 들었습니다. 결승 상대가 {teamName}이 아니었으면 덜 기뻤을 겁니다.' },
  { id: 'rf_lost_bold_1', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'bold'), text: '큰소리치실 만했습니다. {score}, 오늘은 할 말이 없습니다.' },
  { id: 'rf_lost_bold_2', weight: 1, mood: 'angry', fits: rivalAfter('L', 'bold'), text: '{score}. 보내신 답장은 안 지우고 두겠습니다. 언젠가 다시 꺼내 볼 날이 있겠죠.' },
  { id: 'rf_lost_calm', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'calm'), text: '그 차분한 답장을 보고 알아봤어야 했습니다. {score}, 축하합니다.' },
  { id: 'rf_lost_silent', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'silent'), text: '말을 아끼신 이유가 있었군요. {score}, 오늘은 한 수 배웠습니다.' },
  { id: 'rf_lost_none', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'none'), text: '답장 대신 {score}를 보내셨네요. 잘 받았습니다.' },
  { id: 'rf_lost_heavy', weight: 2, mood: 'angry', fits: (c) => rivalAfter('L')(c) && c.margin >= 3, text: '{score}. 변명은 없습니다. 이 경기 영상은 내일 아침에 전부 같이 볼 겁니다.' },
  { id: 'rf_lost_late', weight: 2, mood: 'troubled', fits: (c) => rivalAfter('L')(c) && c.isLate, text: '{late}분 실점은 약도 없습니다. 축하합니다. 오늘은 잠이 안 오겠네요.' },
  { id: 'rf_out', weight: 3, mood: 'troubled', fits: (c) => c.tie === 'out', text: '저희는 여기까지입니다. 꼭 끝까지 올라가십시오. 그래야 덜 억울하죠.' },
  { id: 'rf_cup_lost', weight: 3, mood: 'troubled', fits: (c) => c.tie === 'cup' && c.result === 'L', text: '트로피 드는 걸 끝까지 보고 나왔습니다. 축하합니다. 오늘은 그쪽 날이었습니다.' },
  { id: 'rf_drew_bold', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'bold'), text: '세게 말씀하시더니 결과는 {score}. 저도 큰소리칠 처지는 아니네요.' },
  { id: 'rf_drew_calm', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'calm'), text: '{score}. 서로 반씩만 웃고 갑시다. 답장처럼 경기도 침착하시더군요.' },
  { id: 'rf_drew_quiet', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'silent', 'none'), text: '{score}로 끝났으니 이 얘기는 아직 안 끝난 걸로 하죠.' },
  { id: 'rf_drew_goalless', weight: 2, mood: 'neutral', fits: (c) => rivalAfter('D')(c) && c.goalless, text: '제가 문자까지 보냈는데 0-0이라니요. 서로 수비 연습만 했나 봅니다.' },
  { id: 'rf_won_silent_2', weight: 1, mood: 'neutral', fits: rivalAfter('W', 'silent'), text: '{score}. 말씀이 짧으셔서 속을 끝까지 모르겠더군요. 그래도 이겼으니 됐습니다.' },
  { id: 'rf_won_none_2', weight: 1, mood: 'pleased', fits: rivalAfter('W', 'none'), text: '제 문자는 못 보신 걸로 하겠습니다. {score}, 스코어는 보셨겠죠.' },
  { id: 'rf_won_heavy_2', weight: 2, mood: 'pleased', fits: (c) => rivalAfter('W')(c) && c.margin >= 3, text: '{score}. 저도 이런 날이 자주 있지는 않습니다. 문자는 짧게 줄이겠습니다.' },
  { id: 'rf_through_2', weight: 3, mood: 'pleased', fits: wentCloseThrough, text: '저희가 다음으로 갑니다. 솔직히 {teamName}은 당분간 안 만났으면 좋겠습니다.' },
  { id: 'rf_lost_calm_2', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'calm'), text: '{score}. 답장도 경기도 흔들리지 않으셨네요. 오늘은 저희가 급했습니다.' },
  { id: 'rf_lost_silent_2', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'silent'), text: '그 짧은 답장 뒤에 이런 경기가 있을 줄은 몰랐습니다. {score}, 축하합니다.' },
  { id: 'rf_lost_none_2', weight: 1, mood: 'troubled', fits: rivalAfter('L', 'none'), text: '답장이 없어서 바쁘신 줄 알았더니 이걸 준비하셨군요. {score}, 저희가 졌습니다.' },
  { id: 'rf_lost_heavy_2', weight: 2, mood: 'troubled', fits: (c) => rivalAfter('L')(c) && c.margin >= 3, text: '{score}. 선수들보다 제가 먼저 반성문을 써야겠습니다. 오늘은 완패입니다.' },
  { id: 'rf_out_2', weight: 3, mood: 'troubled', fits: (c) => c.tie === 'out', text: '떨어진 날이라 길게는 못 쓰겠습니다. 올라가신 것, 축하합니다.' },
  { id: 'rf_drew_bold_2', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'bold'), text: '{score}. 큰소리친 쪽도 들은 쪽도 빈손이네요. 오늘은 서로 조용히 들어갑시다.' },
  { id: 'rf_drew_calm_2', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'calm'), text: '답장 읽을 때부터 쉽게 안 지겠구나 싶었습니다. {score}, 저희도 안 졌고요.' },
  { id: 'rf_drew_quiet_2', weight: 1, mood: 'neutral', fits: rivalAfter('D', 'silent', 'none'), text: '{score}. 이긴 사람이 없으니 오늘은 저도 길게 쓸 말이 없네요. 수고하셨습니다.' },
  { id: 'rf_through_answer', weight: 3, mood: 'pleased', fits: (c) => wentEasilyThrough(c) && c.stance !== 'none', text: '저희가 다음으로 갑니다. 보내 주신 답장은 경기 끝나고 한 번 더 읽었습니다. 수고하셨습니다.' },
  { id: 'rf_through_clear', weight: 3, mood: 'pleased', fits: (c) => wentEasilyThrough(c) && c.result === 'W' && c.margin >= 2, text: '저희가 다음으로 갑니다. 오늘은 준비한 게 다 됐네요. 내일이면 또 안 되는 게 보이겠지만요.' },
  { id: 'rf_through_quiet', weight: 3, mood: 'neutral', fits: wentEasilyThrough, text: '저희가 다음으로 갑니다. 이런 날은 무슨 말을 해도 위로가 안 되겠죠. 조심히 들어가십시오.' },
];

export interface ExAfterCase {
  isGk: boolean;
  /** a striker or a midfielder: only of him a goal is missed */
  isAttacker: boolean;
  goals: number;
  assists: number;
  /** his result */
  result: 'W' | 'D' | 'L';
  /** goals he let in (a keeper) */
  conceded: number;
  mood: 'warm' | 'edgy' | 'none';
}

const scorer = (c: ExAfterCase): boolean => c.goals >= 1;
const blank = (c: ExAfterCase): boolean => !c.isGk && c.goals === 0 && c.assists === 0;
const dry = (c: ExAfterCase): boolean => blank(c) && c.isAttacker && c.result !== 'W';
/** His side won without a goal of his */
const wonQuietly = (c: ExAfterCase): boolean => c.result === 'W' && c.goals === 0;

export const EX_FOLLOW_UPS: ReadonlyArray<PhoneFollowUpScript<ExAfterCase>> = [
  { id: 'xf_goal_warm', weight: 1, mood: 'neutral', fits: (c) => scorer(c) && c.mood === 'warm', text: '골은 넣었는데 세리머니는 짧게 했습니다. 보내 주신 문자가 생각나서요.' },
  { id: 'xf_goals_warm', weight: 3, mood: 'pleased', fits: (c) => c.goals >= 2 && c.mood !== 'edgy', text: '{scored}골이나 넣을 줄은 저도 몰랐습니다. 죄송하다는 말은 안 하겠습니다. 감사했습니다.' },
  { id: 'xf_goal_edgy', weight: 1, mood: 'pleased', fits: (c) => scorer(c) && c.mood === 'edgy', text: '문자 답장은 골로 보냈습니다. 잘 받으셨죠?' },
  { id: 'xf_goals_edgy', weight: 3, mood: 'pleased', fits: (c) => c.goals >= 2 && c.mood === 'edgy', text: '그 문자 덕분인지 오늘 몸이 가벼웠습니다. {scored}골, 하나는 감독님 몫으로 치겠습니다.' },
  { id: 'xf_goal_none', weight: 1, mood: 'neutral', fits: (c) => scorer(c) && c.mood === 'none', text: '답장은 없으셨지만 골은 보셨을 겁니다. 그걸로 됐습니다.' },
  { id: 'xf_goal_lost', weight: 2, mood: 'troubled', fits: (c) => scorer(c) && c.result === 'L', text: '골을 넣고도 졌네요. {score}. 예전 팀이라 더 아쉽습니다.' },
  { id: 'xf_blank_warm', weight: 1, mood: 'troubled', fits: (c) => dry(c) && c.mood === 'warm', text: '오늘은 골이 없었습니다. 그쪽 수비가 아직도 저를 너무 잘 아네요.' },
  { id: 'xf_blank_edgy', weight: 1, mood: 'troubled', fits: (c) => dry(c) && c.mood === 'edgy', text: '오늘은 한 골도 못 넣었습니다. 그 문자, 한동안 생각날 것 같습니다.' },
  { id: 'xf_blank_edgy_lost', weight: 2, mood: 'angry', fits: (c) => blank(c) && c.mood === 'edgy' && c.result === 'L', text: '그렇게 답하셔서 꼭 이기고 싶었습니다. {score}, 분하지만 인정합니다.' },
  { id: 'xf_blank_none', weight: 1, mood: 'neutral', fits: (c) => dry(c) && c.mood === 'none', text: '바쁘신 것 같아 짧게 씁니다. 골은 없었지만 그 유니폼을 다시 봐서 반가웠습니다.' },
  { id: 'xf_blank_drew', weight: 2, mood: 'neutral', fits: (c) => blank(c) && c.result === 'D', text: '{score}. 아무도 안 웃는 날이네요. 그래도 저는 반가웠습니다.' },
  { id: 'xf_keeper_beaten', weight: 2, mood: 'troubled', fits: (c) => c.isGk && c.conceded >= 2 && c.result !== 'W', text: '{conceded}골 먹고 문자 드리기가 민망합니다. 같은 편일 때는 든든한 공격수들이었는데 말이죠.' },
  { id: 'xf_keeper_clean', weight: 2, mood: 'pleased', fits: (c) => c.isGk && c.conceded === 0, text: '하나도 안 먹었습니다. 훈련장에서 매일 먹던 골을 오늘 다 갚은 기분입니다.' },
  { id: 'xf_won_edgy', weight: 2, mood: 'pleased', fits: (c) => wonQuietly(c) && c.mood === 'edgy', text: '{score}, 이긴 건 저희입니다. 그 문자 답장은 이걸로 하겠습니다.' },
  { id: 'xf_won_warm', weight: 1, mood: 'pleased', fits: (c) => wonQuietly(c) && c.mood === 'warm', text: '{score}, 오늘은 저희가 이겼습니다. 감독님 앞이라 티는 안 냈습니다.' },
  { id: 'xf_won_none', weight: 1, mood: 'neutral', fits: (c) => wonQuietly(c) && c.mood === 'none', text: '{score}, 오늘은 저희가 이겼습니다. 바쁘신 줄 알지만 인사는 드리고 싶었습니다.' },
  { id: 'xf_back_lost', weight: 1, mood: 'troubled', fits: (c) => blank(c) && !c.isAttacker && c.result === 'L', text: '{score}. 막아야 할 사람이 옛 동료들이라 더 힘들었습니다.' },
  { id: 'xf_assist', weight: 2, mood: 'pleased', fits: (c) => !c.isGk && c.goals === 0 && c.assists >= 1 && c.result !== 'L', text: '골 대신 도움이었습니다. 제 패스, 아직 쓸 만하죠?' },
  { id: 'xf_assist_lost', weight: 2, mood: 'troubled', fits: (c) => !c.isGk && c.goals === 0 && c.assists >= 1 && c.result === 'L', text: '도움은 했는데 이기지는 못했네요. {score}. 예전 팀은 여전히 까다롭습니다.' },
  { id: 'xf_keeper_won', weight: 2, mood: 'pleased', fits: (c) => c.isGk && c.conceded >= 1 && c.result === 'W', text: '{score}. 이겼는데 {conceded}골은 먹었습니다. 옛 동료들이 제 약점을 너무 잘 압니다.' },
];

/* ------------------------------------------------------------------------------------- how a script is sent */

/** What happens after the reply is sent: the first line of its kind not read on this run yet */
export const AFTER_REPLY: Readonly<Record<string, readonly string[]>> = {
  'rival_manager.calm': [
    '답장이 라커룸까지 퍼졌습니다. 다들 피식 웃고 훈련을 나갑니다.',
    '코치진이 답장을 돌려 읽고 고개를 끄덕입니다. 훈련은 예정대로입니다.',
    '읽음 표시가 뜨고 조용해졌습니다. 우리는 평소처럼 훈련을 마쳤습니다.',
    '주장이 답장을 보고 좋다고 합니다. 식당이 평소처럼 시끄럽습니다.',
    '답장을 보내고 휴대폰을 엎어 놓습니다. 훈련 시작 10분 전입니다.',
    '답장이 가자마자 엄지 하나가 돌아왔습니다. 옆에서 보던 선수들이 웃습니다.',
  ],
  'rival_manager.bold': [
    '답장이 선수단 단톡방에 올라갔습니다. 이제 말한 대로 하는 일만 남았습니다.',
    '선수들이 그 문장을 벌써 외웠습니다. 결과가 나와야 끝나는 얘기입니다.',
    '읽음 표시는 떴는데 답이 없습니다. 이 말은 경기가 끝나면 다시 나올 겁니다.',
    '누가 답장을 종이에 써서 라커룸에 붙였습니다. 떼는 건 경기 뒤입니다.',
    '선수들이 답장을 소리 내어 읽습니다. 마지막 단어에서 다 같이 책상을 칩니다.',
    '보내고 나니 라커룸이 잠깐 조용해집니다. 다들 할 일을 알아들은 얼굴입니다.',
  ],
  'rival_manager.silent': [
    '짧은 답장으로 끝났습니다. 남은 시간은 선발로 나갈 선수들과 보냈습니다.',
    '더 오간 말은 없습니다. 바로 이어진 전술 미팅에서 선발 선수들 질문이 많습니다.',
    '상대도 더 묻지 않았습니다. 휴대폰은 서랍에 넣고 선발 명단을 다시 봅니다.',
    '문자는 한 줄로 끝났고, 베스트 일레븐 훈련이 평소보다 길어졌습니다.',
    '답장을 보내고 바로 훈련장으로 나갔습니다. 선발조가 먼저 몸을 풀고 있습니다.',
  ],
  'former_player.warm': [
    '그 답장을 옛 동료들도 돌려 봤습니다. 훈련장에 옛날얘기가 한참 돕니다.',
    '웃는 얼굴 하나가 돌아왔습니다. 옆에서 보던 선수들도 좋아합니다.',
    '고맙다는 답이 왔습니다. 남은 선수들이 그걸 보고 어깨를 폅니다.',
    '친했던 선수들이 안부를 같이 전해 달라고 합니다. 라커룸이 훈훈합니다.',
    '답장을 본 막내가 저도 나중에 연락드려도 되냐고 묻습니다. 다들 웃습니다.',
  ],
  'former_player.edgy': [
    '선수들이 답장을 보고 낄낄댑니다. 훈련에서 태클이 한 뼘 깊어졌습니다.',
    '답장이 돌자 선수들이 피식 웃습니다. 훈련장 목소리가 조금 커졌습니다.',
    '정은 정이고 경기는 경기라는 말이 라커룸에서 나옵니다. 다들 고개를 끄덕입니다.',
  ],
  'former_player.edgy.fail': [
    '친했던 선수 몇 명이 답장을 보고 말이 없어졌습니다.',
    '너무 차갑다는 말이 라커룸에서 나왔습니다. 옛 동료가 아직 많습니다.',
    '그 친구, 지금쯤 답장 읽었겠지, 하고 누가 중얼거립니다. 식당이 조금 조용합니다.',
  ],
  'press.calm': [
    '기자가 받아 적고 고개를 끄덕입니다. 라커룸도 조용히 넘어갔습니다.',
    '기사 제목이 얌전하게 나갈 것 같습니다. 선수들도 편해 보입니다.',
    '더 묻는 사람이 없었습니다. 훈련은 제시간에 시작했습니다.',
    '녹음기가 꺼지고 기자가 고맙다고 인사합니다. 선수들도 하던 이야기를 이어 갑니다.',
    '기사는 짧게 나갈 것 같습니다. 라커룸 텔레비전은 다시 축구 중계로 돌아갔습니다.',
  ],
  'press.bold': [
    '기자가 그 문장에 밑줄을 두 번 긋습니다. 선수들이 기사를 돌려 봅니다.',
    '답변이 짧게 잘려 여기저기 퍼졌습니다. 라커룸은 좋아합니다.',
    '기자가 정말 그대로 써도 되냐고 되묻습니다. 옆에 있던 선수들이 대신 고개를 끄덕입니다.',
  ],
  'press.bold.fail': [
    '제목이 생각보다 세게 뽑혔습니다. 선수들이 부담스러워합니다.',
    '그 한마디만 잘려서 돌아다닙니다. 라커룸이 조금 어색해졌습니다.',
    '기사 댓글이 금방 수백 개입니다. 몇몇 선수는 휴대폰을 가방 깊이 넣었습니다.',
  ],
  'press.silent': [
    '기자가 수첩을 덮습니다. 선발로 나갈 선수들은 신경 쓸 기사가 하나 줄었습니다.',
    '질문은 거기서 끝났습니다. 선발 선수들과 다음 경기 준비로 넘어갑니다.',
    '기자가 한 번 더 물으려다 맙니다. 선발 선수들은 그 사이 몸을 다 풀었습니다.',
    '인터뷰가 일찍 끝나 전술 미팅을 앞당겼습니다. 선발 선수들이 반깁니다.',
  ],
};

const REPLY_LABEL: Readonly<Record<string, string>> = {
  'rival_manager.calm': '여유로운 응수',
  'rival_manager.bold': '강경 맞불',
  'rival_manager.silent': '존중하고 끝낸다',
  'former_player.warm': '따뜻하게',
  'former_player.edgy': '쌀쌀맞게',
  'press.calm': '침착하게',
  'press.bold': '세게',
  'press.silent': '말을 아낀다',
};

const STANCES: Readonly<Record<PhoneStoryChannel, readonly PhoneStance[]>> = {
  rival_manager: ['calm', 'bold', 'silent'],
  former_player: ['warm', 'edgy'],
  press: ['calm', 'bold', 'silent'],
};

/** Small on purpose: a rival's bold answer moves nothing until the match has been played */
function toChoice(channel: PhoneStoryChannel, stance: PhoneStance, quote: string, index: number): ManagerEventChoiceDef {
  const key = `${channel}.${stance}`;
  const line = (k: string): string => AFTER_REPLY[k][index % AFTER_REPLY[k].length];
  const base = { id: stance, label: REPLY_LABEL[key], toneTag: REPLY_LABEL[key], quote };
  // no word for the gallery: only the men who are going to play get something out of it.
  // It has no odds and cannot fail; the tier is there because a 'safe' one is cut down to +1, which the calm answer gives to everybody
  if (stance === 'silent') return { ...base, riskTier: 'medium', successEffect: { starterMoraleDelta: 2, reactionText: line(key) } };
  if (channel === 'rival_manager' && stance === 'bold') return { ...base, successEffect: { reactionText: line(key) } };
  if (stance === 'calm' || stance === 'warm') return { ...base, successEffect: { teamMoraleDelta: 1, reactionText: line(key) } };
  return {
    ...base,
    riskTier: 'medium',
    successChance: 0.68,
    successEffect: { teamMoraleDelta: 1, reactionText: line(key) },
    failEffect: { teamMoraleDelta: -1, reactionText: line(`${key}.fail`) },
  };
}

const STORY_TITLE: Readonly<Record<PhoneStoryChannel, string>> = {
  rival_manager: '상대 감독의 문자',
  former_player: '옛 선수의 문자',
  press: '기자 질문',
};

function toTemplate<C>(channel: PhoneStoryChannel, script: PhoneScript<C, never>, index: number): ManagerEventTemplate {
  const replies = script.replies as Readonly<Partial<Record<PhoneStance, string>>>;
  return {
    id: script.id,
    category: 'press_conference',
    targetScope: 'team',
    trigger: 'any',
    title: STORY_TITLE[channel],
    speakerLabel: STORY_TITLE[channel],
    prompt: script.wordings[0],
    variants: script.wordings.slice(1).map((prompt, i) => ({ id: `w${i + 2}`, prompt })),
    // an old pupil gets two answers: nobody leaves him without one on purpose
    choices: STANCES[channel].map((s) => toChoice(channel, s, replies[s] ?? '', index)) as ManagerEventTemplate['choices'],
  };
}

export const PHONE_SCRIPT_CHANNEL: ReadonlyMap<string, PhoneStoryChannel> = new Map<string, PhoneStoryChannel>([
  ...RIVAL_SCRIPTS.map((s) => [s.id, 'rival_manager'] as const),
  ...EX_PLAYER_SCRIPTS.map((s) => [s.id, 'former_player'] as const),
  ...PRESS_SCRIPTS.map((s) => [s.id, 'press'] as const),
]);

/** The scripts in the form every question on the phone has, so it is stored, shown and answered like the others */
export const PHONE_SCRIPT_TEMPLATES: readonly ManagerEventTemplate[] = [
  ...RIVAL_SCRIPTS.map((s, i) => toTemplate('rival_manager', s, i)),
  ...EX_PLAYER_SCRIPTS.map((s, i) => toTemplate('former_player', s, i)),
  ...PRESS_SCRIPTS.map((s, i) => toTemplate('press', s, i)),
];

/** Papers that already write in the news tab (the round's authors in the news engine) */
export const PRESS_OUTLETS: Readonly<Record<LeagueId, readonly string[]>> = {
  epl: ['프리미어 데일리', '잉글리시 풋볼 위클리', '킥오프 리포트'],
  laliga: ['라리가 인사이드', '마드리드 스포츠 일보', '이베리아 풋볼'],
  seriea: ['칼초 데일리', '세리에 위클리', '밀라노 스포츠 저널'],
  bundesliga: ['분데스 리포트', '라인 풋볼 차이퉁', '독일 축구 위클리'],
  ligue1: ['리그 1 인사이드', '파리 스포츠 데일리', '프로방스 풋볼 위클리'],
};

/* ------------------------------------------------------------------------------ face to face, once a season */

export interface RivalScene {
  fits: (c: RivalPhoneCase) => boolean;
  /** about one night, so it goes before the scenes that suit every old enemy */
  isMemory?: true;
  template: ManagerEventTemplate;
  /** other ways to open it; every answer has to fit each of them */
  openings?: readonly string[];
}

function scene(
  id: string,
  sceneIdOverride: ManagerEventSceneId,
  category: 'press_conference' | 'locker_room',
  title: string,
  speakerLabel: string,
  prompt: string,
  choices: ManagerEventTemplate['choices'],
): ManagerEventTemplate {
  return { id, category, targetScope: 'team', trigger: 'big_match', sceneIdOverride, title, speakerLabel, prompt, choices };
}

/**
 * The gamble, the steady answer and the light one. The steady one is for the men who are going to play, the joke for
 * everybody and for those who are down. (No odds on the steady one: the tier is there because a 'safe' one is cut to +1.)
 */
function answers(
  bold: readonly [label: string, quote: string, good: string, bad: string],
  calm: readonly [label: string, quote: string, good: string],
  light: readonly [label: string, quote: string, good: string],
): ManagerEventTemplate['choices'] {
  return [
    {
      id: 'bold', label: bold[0], toneTag: '승부수', quote: bold[1], riskLabel: '도박 (65%)', successChance: 0.65,
      successEffect: { teamMoraleDelta: 2, reactionText: bold[2] },
      failEffect: { teamMoraleDelta: -1, reactionText: bold[3] },
    },
    { id: 'calm', label: calm[0], toneTag: '침착', quote: calm[1], riskTier: 'medium', successEffect: { starterMoraleDelta: 2, reactionText: calm[2] } },
    {
      id: 'light', label: light[0], toneTag: '농담', quote: light[1],
      successEffect: { teamMoraleDelta: 1, frozenReliefBonus: 1, reactionText: light[2] },
    },
  ];
}

export const RIVAL_SCENES: readonly RivalScene[] = [
  {
    fits: openScore('final_loss'),
    isMemory: true,
    template: scene(
      'rs_empty_shelf', 'club_trophy_corridor', 'locker_room', '비어 있는 한 칸', '트로피 복도 · 주장',
      '여기가 {mWhen} {mStage} 트로피 자리였습니다. {foe}한테 넘겨준 뒤로 비어 있고요. 애들이 여기만 오면 말이 없어집니다.',
      answers(
        ['칸 크기를 재 두라고 한다', '"줄자 가져와서 칸 크기 재 둬. {foe}부터 이기고 여기 채울 거 찾으러 가자."', '누가 진짜로 줄자를 가져왔습니다. 가로세로를 벽에 적어 놨습니다.', '아무도 줄자를 가지러 가지 않았습니다. 발소리만 멀어집니다.'],
        ['그 자리는 그대로 두라고 한다', '"비워 둬. 보면서 지나다니자. 이번에는 저쪽 벤치를 조용하게 만들면 된다."', '주장이 빈칸을 손등으로 한 번 툭 치고 지나갑니다.'],
        ['청소나 하자고 한다', '"빈칸에 먼지 앉은 거 봐라. 이긴 사람들이 와서 닦는 걸로 하자."', '막내가 소매로 유리를 문지릅니다. 다들 웃습니다.'],
      ),
    ),
  },
  {
    fits: (c) => HURT_US.includes(c.memory) && c.isPaid === false,
    isMemory: true,
    template: scene(
      'rs_old_score', 'locker_prematch_tactics', 'locker_room', '전술판 구석의 숫자', '경기 직전 라커룸 · 주장',
      '전술판 구석에 {ourScore}, {mWhen} {mStage} 스코어가 적혀 있습니다. 누가 썼는지는 말을 안 합니다. 지울까요?',
      answers(
        ['더 크게 쓰라고 한다', '"지우지 마. 더 크게 써. 나갈 때 한 번씩 보고 나가."', '펜 뚜껑 여는 소리가 납니다. 신발 끈 묶는 손이 빨라졌습니다.', '숫자만 커지고 말수는 줄었습니다.'],
        ['직접 지운다', '"이건 내가 지운다. 이번 경기는 0-0에서 시작하는 거야."', '지우개질 두 번에 숫자가 사라집니다. 다들 앞을 봅니다.'],
        ['글씨체로 범인을 찾는다', '"글씨체 보니까 누군지 알겠다. 이기면 모른 척해 준다."', '세 명이 동시에 손을 듭니다. 라커룸이 터졌습니다.'],
      ),
    ),
  },
  {
    fits: (c) => c.p >= 2,
    template: scene(
      'rs_tunnel', 'stadium_tunnel', 'locker_room', '터널에서 마주친 감독', '입장 터널 · 상대 감독',
      '또 뵙네요, 감독님. 이번이 벌써 {nth}번째인데 이렇게 나란히 서는 건 늘 어색합니다. 이번에는 누가 웃으면서 나갈까요?',
      answers(
        ['먼저 이기겠다고 한다', '"웃는 건 한 사람만 하겠죠. 저는 웃을 준비를 하고 왔습니다."', '뒤에 서 있던 선수들이 그 말을 들었습니다. 줄이 한 걸음 앞으로 나갑니다.', '상대 감독도 웃습니다. 우리 줄만 조금 굳었습니다.'],
        ['악수를 길게 한다', '"어색하면 악수라도 오래 하시죠. 좋은 경기 부탁드립니다."', '악수가 3초를 넘깁니다. 선수들도 옆줄과 인사를 나눕니다.'],
        ['손이 차다고 한다', '"손이 차시네요. 긴장하셨습니까? 실은 저도 그렇습니다."', '맨 앞에 선 주장이 웃음을 참습니다.'],
      ),
    ),
    openings: ['이번이 {nth}번째입니다, 감독님. 이쯤이면 덜 어색할 줄 알았는데 똑같네요. 오늘은 끝나고 누가 웃을까요?'],
  },
  {
    fits: (c) => c.p >= 2 && isHighScoring(c),
    template: scene(
      'rs_one_word', 'press_ucl_night', 'press_conference', '상대 벤치에 한마디', '경기 전 기자회견 · 스포츠 기자',
      '{foe}와 벌써 {p}번 싸웠습니다. 저쪽 벤치에 먼저 한마디 하신다면요?',
      answers(
        ['이긴다고 못 박는다', '"적어 가세요. 이번에는 저희가 이깁니다. 틀리면 회견장 커피는 제가 삽니다."', '자판 소리가 한꺼번에 빨라집니다. 선수들 휴대폰이 동시에 울립니다.', '제목만 세게 나갔습니다. 선수들이 부담스러워합니다.'],
        ['상대를 치켜세운다', '"좋은 팀이고 좋은 감독이죠. 그래서 저희도 제일 좋은 모습으로 나갑니다."', '회견이 조용히 끝났습니다. 선수들이 고개를 끄덕입니다.'],
        ['골 수로 답한다', '"지금까지 {p}경기에 {goals}골입니다. 지루하진 않을 테니 일찍들 오세요."', '회견장에 웃음이 돌았습니다. 선수들도 그 숫자를 처음 알았답니다.'],
      ),
    ),
  },
  {
    fits: (c) => c.stage >= 2 && c.prev !== undefined,
    template: scene(
      'rs_video', 'video_analysis_room', 'locker_room', '세 번째 돌려 본 영상', '영상 분석실 · 주장',
      '{foe}전 영상입니다. {pWhen} {pStage}, {pOurs} 경기요. 같은 장면을 벌써 세 번째 돌려 보고 있습니다. 한마디 해 주시죠.',
      answers(
        ['영상을 끄고 일어선다', '"영상은 여기까지. {foe}가 뭘 하든 우리가 먼저 한다."', '의자 끄는 소리가 한꺼번에 납니다. 다들 훈련장으로 먼저 나갑니다.', '화면은 꺼졌는데 몇 명은 아직 빈 화면을 보고 있습니다.'],
        ['한 장면만 짚어 준다', '"여기 하나만 기억하자. 나머지는 이미 다 할 줄 안다."', '주장이 그 장면을 수첩에 옮겨 적습니다. 분위기가 차분합니다.'],
        ['과자를 찾는다', '"세 번이나 볼 거면 과자라도 사 오지 그랬냐. 네 번째는 이기고 나서 보자."', '누가 가방에서 진짜로 과자를 꺼냅니다. 다들 웃습니다.'],
      ),
    ),
  },
  {
    fits: (c) => c.stage >= 2,
    template: scene(
      'rs_fan_note', 'fan_open_training', 'locker_room', '담장에 붙은 종이', '훈련장 · 주장',
      '훈련장 담장에 종이가 한 장 붙었습니다. 다른 팀은 몰라도 {foe}한테는 지지 말아 달라고 적혀 있습니다. 지나갈 때마다 다들 봅니다. 떼어 둘까요?',
      answers(
        ['라커룸 문에 붙이라고 한다', '"떼서 라커룸 문에 붙여. 답장은 {foe}전 이기고 나서 쓴다."', '막내가 종이를 들고 뛰어갑니다. 훈련 소리가 커졌습니다.', '라커룸 문에 붙이고 나니 다들 그 문을 조용히 지나갑니다.'],
        ['그대로 두라고 한다', '"그냥 둬. 저 마음이나 우리 마음이나 똑같다. 하던 대로 준비하자."', '선수들이 지나가면서 종이를 한 번씩 만지고 갑니다.'],
        ['답장부터 쓰자고 한다', '"밑에 한 줄 적어 드려. 저희도 똑같은 생각입니다, 하고."', '선수들이 펜을 돌려 가며 한 줄씩 적습니다. 다들 웃습니다.'],
      ),
    ),
  },
];
