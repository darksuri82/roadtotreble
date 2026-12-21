import type { CommunityBoardTag } from '../types/dynasty';
import { josa } from './newsTemplates';

/**
 * Picks 로/으로 after a number or score read aloud in Korean ("2-0으로", "3-1로", "승점 76으로").
 * 1·7·8 end in ㄹ and 2·4·5·9 end in a vowel (→ 로); 0·3·6 end in another consonant (→ 으로).
 */
export function withRo(value: string | number): string {
  const text = String(value).trim();
  const lastDigit = text.match(/(\d)\D*$/)?.[1];
  const useEuro = lastDigit !== undefined && ['0', '3', '6'].includes(lastDigit);
  return `${text}${useEuro ? '으로' : '로'}`;
}

type JosaPair = '은/는' | '이/가' | '을/를' | '과/와';

/** Returns only the particle for `word` (e.g. `이`/`가`) so it can follow a parenthesised stat. */
function pt(word: string, pair: JosaPair): string {
  const trimmed = (word ?? '').trim();
  return josa(trimmed, pair).slice(trimmed.length);
}

/**
 * v11.3.0 — Domestic cup & title-race (six-pointer) news / community template banks.
 *
 * Every template carries a stable id with a long-lived prefix (`cup-` / `trc-`) so the
 * dynasty-wide `usedNewsTemplateIds` list keeps them across all 3 dynasty seasons and the
 * same sentence does not repeat until its whole pool has been used.
 */

export const CUP_TEMPLATE_ID_PREFIX = 'cup-';
export const TITLE_RACE_TEMPLATE_ID_PREFIX = 'trc-';

export interface CupStoryContext {
  club: string;
  /** Real Korean cup name from `cup.meta.koreanName` (e.g. `FA 컵`, `코파 델 레이`) */
  cup: string;
  /** `16강` / `8강` / `4강` / `결승` */
  stage: string;
  /** What a win at this stage means: `8강 진출` / `4강 진출` / `결승 진출` / `우승` */
  nextStep: string;
  opp: string;
  oppRank: number;
  userRank: number;
  rankGap: number;
  /** Score from the user's perspective (incl. extra time), or winner perspective for other-club stories */
  score: string;
  /** Penalty shootout score (`5-4`) or empty string */
  pens: string;
  /** Optional leading-space sentence explaining ET / shootout, or empty string */
  decider: string;
  hero: string;
  heroRating: string;
  ourStar: string;
  oppStar: string;
  /** Full sentence framing the double / treble picture from real standings */
  ambition: string;
  /** Short headline tag: `더블 향한 첫 단추` etc. */
  trophyTag: string;
  rotated: number;
  rotatedNames: string;
  winner: string;
  loser: string;
  winnerRank: number;
  loserRank: number;
}

export interface TitleRaceContext {
  club: string;
  /** Opponent (six-pointer) or main title rival (situational stories) */
  rival: string;
  rank: number;
  rivalRank: number;
  points: number;
  rivalPoints: number;
  gap: number;
  /** `3점 차` / `승점 동률` */
  gapTag: string;
  /** Full sentence describing the points gap between club & rival */
  gapLine: string;
  rivalStar: string;
  /** `리그 12골` or `OVR 89` */
  rivalStarStat: string;
  ourStar: string;
  ourStarStat: string;
  /** Last-5 form rendered as counts, e.g. `3승 1무 1패` */
  form: string;
  rivalForm: string;
  score: string;
  hero: string;
  heroRating: string;
  round: number;
  /** Round of the upcoming match (preview) */
  matchRound: number;
  remaining: number;
  magic: number;
  /** Closest chaser (when leading) */
  chaser: string;
  lead: number;
  /** `단 2점 차` / `승점 동률` / `6점 차` */
  leadTag: string;
  /** Leader before this round (retake / final-day stories) */
  prevLeader: string;
  /** `4경기 남기고` / `최종 라운드에서` */
  clinchTag: string;
}

export interface StoryArticleTemplate<C> {
  id: string;
  headline: (c: C) => string;
  body: (c: C) => string;
}

export type StoryCommentVoice = 'diehard' | 'rival' | 'analyst' | 'meme';

export const STORY_COMMENT_VOICES: readonly StoryCommentVoice[] = [
  'diehard',
  'rival',
  'analyst',
  'meme',
];

export interface StoryCommentTemplate<C> {
  id: string;
  voice: StoryCommentVoice;
  text: (c: C) => string;
}

export interface StoryPostTemplate<C> {
  id: string;
  boardTag: CommunityBoardTag;
  title: (c: C) => string;
  body: (c: C) => string;
  comments: (c: C) => Array<{ text: string; isReply?: boolean }>;
  hotWeight?: number;
}

function articles<C>(
  prefix: string,
  list: ReadonlyArray<[(c: C) => string, (c: C) => string]>,
): readonly StoryArticleTemplate<C>[] {
  return list.map(([headline, body], idx) => ({
    id: `${prefix}-${idx + 1}`,
    headline,
    body,
  }));
}

function voiceLines<C>(
  prefix: string,
  voice: StoryCommentVoice,
  list: ReadonlyArray<(c: C) => string>,
): readonly StoryCommentTemplate<C>[] {
  return list.map((text, idx) => ({ id: `${prefix}-${voice}-${idx + 1}`, voice, text }));
}

// ═══════════════════════════════════════════════════════════════════════════
// 1) DOMESTIC CUP ARTICLES
// ═══════════════════════════════════════════════════════════════════════════

export type CupStoryKind =
  | 'giant_kill_win'
  | 'giant_kill_victim'
  | 'other_upset'
  | 'sf_preview'
  | 'sf_win'
  | 'sf_loss'
  | 'final_preview'
  | 'final_win'
  | 'final_loss'
  | 'shootout_win'
  | 'shootout_loss'
  | 'extra_time_win'
  | 'extra_time_loss'
  | 'cup_exit'
  | 'cup_exit_rotation'
  | 'other_champion';

export const CUP_ARTICLE_TEMPLATES: Record<CupStoryKind, readonly StoryArticleTemplate<CupStoryContext>[]> = {
  giant_kill_win: articles<CupStoryContext>('cup-a-gkw', [
    [
      (c) => `[${c.cup} ${c.stage}] 이변의 주인공 ${c.club}! 리그 ${c.oppRank}위 ${josa(c.opp, '을/를')} ${withRo(c.score)} 잡았다`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} 순위표에서 ${c.rankGap}계단 위에 있는 ${josa(c.opp, '을/를')} 꺾는 파란을 일으켰습니다. ${c.hero}(평점 ${c.heroRating})의 활약 속에 ${c.nextStep}에 성공했습니다.`,
    ],
    [
      (c) => `"자이언트 킬링" ${c.club}, 강호 ${c.opp} 격파… ${c.cup} ${c.stage} 최대 이변`,
      (c) => `전력 열세라는 평가를 정면으로 뒤집었습니다. ${josa(c.club, '은/는')} 리그 ${c.oppRank}위 ${josa(c.opp, '을/를')} 상대로 ${c.score} 승리를 거두며 ${c.cup} ${josa(c.nextStep, '을/를')} 확정했습니다.`,
    ],
    [
      (c) => `${c.cup} 대이변! ${c.club}, ${c.opp} 상대로 ${c.score} 반란 성공`,
      (c) => `경기 전 예상은 ${c.opp} 쪽으로 기울어 있었지만 결과는 정반대였습니다. ${josa(c.hero, '을/를')} 중심으로 끈질기게 버틴 ${josa(c.club, '이/가')} ${c.stage}의 주인공이 됐습니다.`,
    ],
    [
      (c) => `순위표는 숫자일 뿐… ${c.userRank}위 ${c.club}, ${c.oppRank}위 ${c.opp} 잡고 ${c.cup} 돌풍`,
      (c) => `리그 순위 ${c.rankGap}계단 차이가 무색했습니다. ${josa(c.club, '은/는')} ${c.score} 승리로 ${c.nextStep}에 성공하며 이번 ${c.cup}의 다크호스로 떠올랐습니다.`,
    ],
    [
      (c) => `${c.opp} 팬들 침묵… ${c.club}, ${c.cup} ${c.stage}에서 짜릿한 업셋`,
      (c) => `${josa(c.oppStar, '을/를')} 앞세운 ${c.opp}의 공세를 견뎌낸 ${josa(c.club, '이/가')} ${withRo(c.score)} 승리했습니다. 컵대회 특유의 낭만이 고스란히 담긴 한 판이었습니다.`,
    ],
  ]),
  giant_kill_victim: articles<CupStoryContext>('cup-a-gkv', [
    [
      (c) => `[${c.cup} 충격] ${c.club}, 리그 ${c.oppRank}위 ${c.opp}에 ${c.score} 덜미… ${c.stage} 탈락`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} 한참 아래 순위의 ${c.opp}에 무릎을 꿇었습니다. ${c.oppStar} 봉쇄에 실패하며 ${c.cup} 도전이 ${c.stage}에서 멈췄습니다.`,
    ],
    [
      (c) => `"이변의 희생양" ${c.club}, ${c.opp} 상대 ${c.score} 패배로 ${c.cup} 조기 퇴장`,
      (c) => `순위표 ${c.rankGap}계단 차이는 아무 의미가 없었습니다. ${josa(c.opp, '은/는')} 끈질긴 수비와 날카로운 역습으로 ${josa(c.club, '을/를')} 무너뜨렸습니다.`,
    ],
    [
      (c) => `자이언트 킬링 당했다… ${c.club}, ${c.cup} ${c.stage}에서 ${c.oppRank}위 팀에 발목`,
      (c) => `우승 후보로 꼽히던 ${josa(c.club, '이/가')} ${withRo(c.score)} 패하며 일찌감치 ${c.cup} 무대에서 내려왔습니다. 팬들은 경기 운영에 대한 아쉬움을 쏟아내고 있습니다.`,
    ],
    [
      (c) => `${c.opp} 팬들 열광, ${c.club} 침묵… ${c.cup} ${c.stage} 최대 이변`,
      (c) => `${c.oppRank}위 ${josa(c.opp, '이/가')} ${c.userRank}위 ${josa(c.club, '을/를')} ${withRo(c.score)} 꺾었습니다. 트로피 하나를 잃은 ${josa(c.club, '은/는')} 이제 리그와 유럽 무대에 집중해야 합니다.`,
    ],
  ]),
  other_upset: articles<CupStoryContext>('cup-a-ups', [
    [
      (c) => `[${c.cup} ${c.stage}] 리그 ${c.winnerRank}위 ${c.winner}, ${c.loserRank}위 ${c.loser} 격파 이변`,
      (c) => `${c.cup} ${c.stage}에서 순위표 ${c.rankGap}계단 차이를 뒤집는 이변이 나왔습니다. ${josa(c.winner, '이/가')} ${withRo(c.score)} ${josa(c.loser, '을/를')} 꺾고 다음 라운드에 올랐습니다.${c.decider}`,
    ],
    [
      (c) => `${c.cup} 이변 속출! ${c.loser}, ${c.winner}에 ${c.score} 충격패`,
      (c) => `우승 후보로 꼽히던 ${c.loser}의 탈락으로 ${c.cup} 판도가 크게 흔들렸습니다. ${josa(c.winner, '은/는')} 리그 ${c.winnerRank}위의 반란을 완성했습니다.${c.decider}`,
    ],
    [
      (c) => `"컵대회의 낭만" ${c.winner}, 강호 ${c.loser} 잡고 ${c.cup} 돌풍`,
      (c) => `리그 ${c.loserRank}위 ${josa(c.loser, '을/를')} 상대로 ${josa(c.winner, '이/가')} ${c.score} 승리를 따냈습니다. 대진표에 이름을 남긴 팀들 모두 긴장할 만한 결과입니다.${c.decider}`,
    ],
    [
      (c) => `${c.loser} 팬들 망연자실… ${c.cup} ${c.stage}서 ${c.winner}에 덜미`,
      (c) => `${josa(c.loser, '이/가')} 리그 ${c.winnerRank}위 ${c.winner}에 ${withRo(c.score)} 패하며 ${c.cup}에서 탈락했습니다.${c.decider}`,
    ],
  ]),
  sf_preview: articles<CupStoryContext>('cup-a-sfp', [
    [
      (c) => `[${c.cup} 4강 프리뷰] ${c.club} vs ${c.opp}, 결승 티켓 걸린 단판 승부`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '과/와')} ${c.oppRank}위 ${josa(c.opp, '이/가')} ${c.cup} 결승 진출을 놓고 맞붙습니다. 상대 핵심 ${c.oppStar} 봉쇄가 최대 관건으로 꼽힙니다. ${c.ambition}`,
    ],
    [
      (c) => `결승까지 단 한 경기… ${c.club}, ${c.cup} 4강서 ${josa(c.opp, '과/와')} 격돌`,
      (c) => `${josa(c.ourStar, '을/를')} 앞세운 ${josa(c.club, '이/가')} ${c.opp}의 ${josa(c.oppStar, '을/를')} 넘어야 결승 무대를 밟습니다. ${c.ambition}`,
    ],
    [
      (c) => `"사실상 결승전" ${c.cup} 4강 빅매치, ${c.club} vs ${c.opp} 출격 명단 관심`,
      (c) => `리그 일정과 맞물린 단판 승부라 로테이션 폭이 승부를 가를 전망입니다. 상대 에이스 ${c.oppStar}의 컨디션도 변수입니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.cup} 4강 D-DAY 임박: ${c.oppStar} 막아야 ${c.club}의 결승 길 열린다`,
      (c) => `${josa(c.club, '은/는')} 리그 ${c.oppRank}위 ${josa(c.opp, '과/와')} 결승행 티켓을 다툽니다. 단판 토너먼트인 만큼 선제골과 세트피스 집중력이 핵심입니다. ${c.ambition}`,
    ],
  ]),
  sf_win: articles<CupStoryContext>('cup-a-sfw', [
    [
      (c) => `[${c.cup} 4강] ${c.club}, ${c.opp} ${c.score} 제압하고 결승 진출!`,
      (c) => `${josa(c.hero, '을/를')} 앞세운 ${josa(c.club, '이/가')} 단판 승부에서 웃었습니다. 이제 ${c.cup} 트로피까지 단 한 경기만 남았습니다. ${c.ambition}`,
    ],
    [
      (c) => `결승 티켓 거머쥔 ${c.club}… ${c.cup} 트로피까지 단 한 걸음`,
      (c) => `${josa(c.opp, '을/를')} 상대로 ${c.score} 승리를 거두며 결승 무대에 올랐습니다. MOM은 ${c.hero}(평점 ${c.heroRating}). ${c.ambition}`,
    ],
    [
      (c) => `"빅매치 강자" ${c.club}, ${c.cup} 4강서 ${c.opp} 꺾고 결승행`,
      (c) => `리그 ${c.oppRank}위 ${josa(c.opp, '을/를')} 상대로 침착한 경기 운영이 빛났습니다. ${josa(c.club, '은/는')} ${withRo(c.score)} 승리하며 결승 진출을 확정했습니다.`,
    ],
    [
      (c) => `${c.hero} 날았다! ${c.club}, ${c.opp} 넘어 ${c.cup} 결승 무대로`,
      (c) => `${c.hero}(평점 ${c.heroRating})${pt(c.hero, '이/가')} 4강 무대를 지배했습니다. ${josa(c.club, '은/는')} ${c.score} 승리로 시즌 트로피를 향한 마지막 관문 앞에 섰습니다. ${c.ambition}`,
    ],
  ]),
  sf_loss: articles<CupStoryContext>('cup-a-sfl', [
    [
      (c) => `[${c.cup} 4강] ${c.club}, ${c.opp}에 ${c.score} 패배… 결승 문턱에서 좌절`,
      (c) => `결승까지 단 한 걸음을 남겨두고 무너졌습니다. ${josa(c.club, '은/는')} ${c.opp}의 집중력에 막혀 ${c.cup} 여정을 4강에서 마감했습니다.`,
    ],
    [
      (c) => `한 끗이 모자랐다… ${c.club}, ${c.cup} 4강 탈락`,
      (c) => `${c.opp} 상대로 ${c.score} 패배. ${josa(c.hero, '이/가')} 분전했지만 결승 티켓은 상대에게 돌아갔습니다.`,
    ],
    [
      (c) => `${c.oppStar} 앞세운 ${c.opp} 벽 높았다, ${c.club} ${c.cup} 결승행 무산`,
      (c) => `상대 에이스 ${josa(c.oppStar, '을/를')} 앞세운 ${josa(c.opp, '이/가')} ${withRo(c.score)} 승리했습니다. ${josa(c.club, '은/는')} 트로피 하나를 내려놓고 리그 레이스에 집중합니다.`,
    ],
    [
      (c) => `"트로피 하나가 날아갔다" ${c.club}, ${c.cup} 4강서 ${c.opp}에 무릎`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} ${c.oppRank}위 ${c.opp}에 ${withRo(c.score)} 패했습니다. 팬들은 결승 문턱에서의 탈락에 깊은 아쉬움을 드러냈습니다.`,
    ],
  ]),
  final_preview: articles<CupStoryContext>('cup-a-fnp', [
    [
      (c) => `[${c.cup} 결승 프리뷰] ${c.club} vs ${c.opp}, 트로피의 주인은?`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '과/와')} ${c.oppRank}위 ${josa(c.opp, '이/가')} ${c.cup} 정상을 놓고 단판 승부를 펼칩니다. 상대 에이스 ${c.oppStar}의 컨디션이 변수로 꼽힙니다. ${c.ambition}`,
    ],
    [
      (c) => `결승 D-DAY 카운트다운… ${c.club} 팬덤, ${c.cup} 결승 응원 총동원`,
      (c) => `${c.cup} 결승을 앞두고 팬들의 기대감이 최고조에 달했습니다. 키 플레이어는 ${c.ourStar}. ${c.ambition}`,
    ],
    [
      (c) => `"우승 아니면 의미 없다" ${c.club}, ${c.cup} 결승서 ${josa(c.opp, '과/와')} 최후의 일전`,
      (c) => `한 시즌 컵 여정의 마침표를 찍을 시간입니다. ${josa(c.club, '은/는')} ${c.opp}의 ${josa(c.oppStar, '을/를')} 막아내야 트로피를 들어 올릴 수 있습니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.cup} 결승 전야: ${c.ourStar} vs ${c.oppStar}, 에이스 맞대결에 시선 집중`,
      (c) => `${c.club}의 ${josa(c.ourStar, '과/와')} ${c.opp}의 ${c.oppStar}. 결승 무대를 지배할 해결사가 누구일지 관심이 쏠립니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.cup} 결승 빌드업: 순위표 ${c.userRank}위 vs ${c.oppRank}위, 단판 승부의 법칙은?`,
      (c) => `리그 순위와 상관없이 결승은 단 한 경기로 갈립니다. 연장과 승부차기까지 대비한 교체 운영이 ${c.club}의 숙제입니다. ${c.ambition}`,
    ],
  ]),
  final_win: articles<CupStoryContext>('cup-a-fnw', [
    [
      (c) => `🏆 [${c.cup} 우승] ${c.club}, ${c.opp} ${c.score} 꺾고 정상 등극!`,
      (c) => `${josa(c.club, '이/가')} ${c.cup} 결승에서 ${josa(c.opp, '을/를')} 제압하고 트로피를 들어 올렸습니다.${c.decider} MOM은 ${c.hero}(평점 ${c.heroRating}). ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 챔피언! ${c.trophyTag}`,
      (c) => `${josa(c.opp, '을/를')} 상대로 한 결승에서 ${withRo(c.score)} 승리했습니다.${c.decider} ${c.ambition}`,
    ],
    [
      (c) => `"${c.hero}의 밤" ${c.club}, ${c.cup} 결승서 ${c.opp} 제압하고 우승`,
      (c) => `${c.hero}(평점 ${c.heroRating})${pt(c.hero, '이/가')} 결승 무대의 주인공이 됐습니다.${c.decider} ${c.ambition}`,
    ],
    [
      (c) => `우승 세리머니 폭발! ${c.club}, ${c.cup} 트로피 품었다 (${c.score})`,
      (c) => `선수단과 팬들이 함께 ${c.cup} 트로피를 들어 올렸습니다.${c.decider} ${c.ambition}`,
    ],
  ]),
  final_loss: articles<CupStoryContext>('cup-a-fnl', [
    [
      (c) => `[${c.cup} 결승] ${c.club}, ${c.opp}에 ${c.score} 패배… 눈앞에서 놓친 트로피`,
      (c) => `트로피까지 단 한 걸음이었지만 마지막 문턱을 넘지 못했습니다.${c.decider} ${josa(c.club, '은/는')} 준우승에 머물렀습니다.`,
    ],
    [
      (c) => `준우승의 눈물… ${c.club}, ${c.cup} 결승서 ${c.opp}에 무릎`,
      (c) => `${c.opp}의 ${josa(c.oppStar, '을/를')} 끝내 막지 못했습니다.${c.decider} 선수단은 리그와 유럽 무대에서의 설욕을 다짐했습니다.`,
    ],
    [
      (c) => `${c.opp} 우승 세리머니 지켜본 ${c.club}, 설욕 다짐`,
      (c) => `${c.cup} 결승에서 ${withRo(c.score)} 패한 ${josa(c.club, '은/는')} 상대의 우승 세리머니를 지켜봐야 했습니다.${c.decider}`,
    ],
    [
      (c) => `"한 경기가 모자랐다" ${c.club}, ${c.cup} 준우승에 그쳐`,
      (c) => `${josa(c.hero, '이/가')} 분전했지만 결승의 승자는 ${c.opp}. 끝내 웃지 못했습니다.${c.decider} 팬들은 패배에도 선수단에 박수를 보냈습니다.`,
    ],
  ]),
  shootout_win: articles<CupStoryContext>('cup-a-pkw', [
    [
      (c) => `[${c.cup} ${c.stage}] 승부차기 ${c.pens} 혈투! ${c.club}, ${c.opp} 꺾고 ${c.nextStep}`,
      (c) => `120분 동안 ${withRo(c.score)} 승부를 가리지 못한 끝에 승부차기에서 웃었습니다. ${josa(c.club, '은/는')} 승부차기 ${withRo(c.pens)} ${c.nextStep}에 성공했습니다.`,
    ],
    [
      (c) => `11m 러시안룰렛의 승자는 ${c.club}! ${c.cup} ${c.stage} 승부차기 ${c.pens}`,
      (c) => `연장전까지 ${c.score}. 숨 막히는 승부차기 끝에 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 따돌렸습니다.`,
    ],
    [
      (c) => `심장 터지는 줄… ${c.club}, ${josa(c.opp, '과/와')} 승부차기 끝 ${c.nextStep}`,
      (c) => `정규시간과 연장전을 합쳐 ${c.score}. 승부차기 ${withRo(c.pens)} ${josa(c.club, '이/가')} 다음 무대로 향합니다.`,
    ],
    [
      (c) => `"강심장" ${c.club} 키커들, 승부차기 ${withRo(c.pens)} ${c.cup} 생존`,
      (c) => `${josa(c.opp, '과/와')} 120분 혈투(${c.score}) 끝에 키커들이 흔들림 없이 승리를 완성했습니다.`,
    ],
  ]),
  shootout_loss: articles<CupStoryContext>('cup-a-pkl', [
    [
      (c) => `[${c.cup} ${c.stage}] 승부차기 ${c.pens} 석패… ${c.club}, 11m 앞에서 눈물`,
      (c) => `120분 동안 ${withRo(c.score)} 맞섰지만 승부차기에서 무너졌습니다. ${c.cup} 여정은 ${c.stage}에서 마침표를 찍었습니다.`,
    ],
    [
      (c) => `120분 버텼지만… ${c.club}, ${c.opp}에 승부차기 패배로 ${c.cup} 탈락`,
      (c) => `연장까지 ${c.score}. 승부차기 ${withRo(c.pens)} 승리는 ${c.opp}에게 돌아갔습니다.`,
    ],
    [
      (c) => `잔인한 승부차기, ${c.club}의 ${c.cup} 여정 ${c.stage}에서 멈췄다`,
      (c) => `${josa(c.opp, '과/와')} 120분 혈투(${c.score}) 끝에 승부차기 ${withRo(c.pens)} 고개를 숙였습니다.`,
    ],
    [
      (c) => `11m 룰렛에서 졌다… ${c.club}, 승부차기 ${withRo(c.pens)} ${c.cup} 퇴장`,
      (c) => `패하지 않고도 탈락했습니다. ${josa(c.club, '은/는')} 120분 동안 ${withRo(c.score)} 맞선 뒤 승부차기에서 밀렸습니다.`,
    ],
  ]),
  extra_time_win: articles<CupStoryContext>('cup-a-etw', [
    [
      (c) => `[${c.cup} ${c.stage}] 연장 혈투 끝 ${c.score}! ${c.club}, ${c.opp} 꺾고 ${c.nextStep}`,
      (c) => `90분 안에 승부를 내지 못했지만 연장전에서 웃었습니다. ${c.hero}(평점 ${c.heroRating})의 활약 속에 ${josa(c.club, '이/가')} ${josa(c.nextStep, '을/를')} 확정했습니다.`,
    ],
    [
      (c) => `120분 체력전의 승자는 ${c.club}… ${c.cup} ${c.nextStep} 확정`,
      (c) => `${c.opp}와의 연장 승부에서 끝까지 집중력을 유지한 ${josa(c.club, '이/가')} ${withRo(c.score)} 승리했습니다.`,
    ],
    [
      (c) => `"연장까지 간 극장" ${c.hero} 활약 ${c.club}, ${c.opp} 제압`,
      (c) => `${c.cup} ${c.stage}에서 연장 혈투가 펼쳐졌습니다. 최종 스코어 ${c.score}, 승자는 ${c.club}입니다.`,
    ],
    [
      (c) => `지옥의 120분 버틴 ${c.club}, ${c.cup} ${c.stage} 연장승`,
      (c) => `체력이 바닥난 상황에서도 마지막까지 버텼습니다. ${josa(c.club, '은/는')} ${c.score} 연장 승리로 ${c.nextStep}에 성공했습니다.`,
    ],
  ]),
  extra_time_loss: articles<CupStoryContext>('cup-a-etl', [
    [
      (c) => `[${c.cup} ${c.stage}] 연장 끝 ${c.score} 석패… ${c.club}, 아쉬운 탈락`,
      (c) => `90분을 버텼지만 연장전에서 무너졌습니다. ${josa(c.club, '은/는')} ${c.opp}에 밀려 ${c.cup} 여정을 마감했습니다.`,
    ],
    [
      (c) => `120분 혈투 끝 무릎… ${c.club}, ${c.opp}에 연장 패배`,
      (c) => `연장전 집중력 싸움에서 밀렸습니다. 최종 스코어 ${withRo(c.score)} ${c.cup} ${c.stage} 탈락이 확정됐습니다.`,
    ],
    [
      (c) => `연장전 체력 싸움서 밀렸다, ${c.club} ${c.cup} 여정 마감`,
      (c) => `${josa(c.opp, '과/와')} 연장까지 가는 접전 끝에 ${withRo(c.score)} 패했습니다. 리그 일정이 이어지는 만큼 체력 회복이 급선무입니다.`,
    ],
    [
      (c) => `90분은 버텼는데… ${c.club}, ${c.cup} ${c.stage} 연장 패배로 퇴장`,
      (c) => `${josa(c.hero, '이/가')} 끝까지 분전했지만 연장 승부(${c.score})의 마지막 미소는 ${c.opp} 쪽이었습니다.`,
    ],
  ]),
  cup_exit: articles<CupStoryContext>('cup-a-ext', [
    [
      (c) => `[${c.cup} ${c.stage}] ${c.club}, ${c.opp}에 ${c.score} 패배로 탈락`,
      (c) => `${josa(c.club, '은/는')} ${c.opp}의 벽을 넘지 못하고 ${c.cup}에서 물러났습니다. 이제 남은 시즌은 리그 레이스에 집중합니다.`,
    ],
    [
      (c) => `${c.club}의 ${c.cup} 도전, ${c.stage}에서 멈췄다`,
      (c) => `리그 ${c.oppRank}위 ${c.opp}에 ${withRo(c.score)} 패했습니다. ${josa(c.hero, '이/가')} 분전했지만 흐름을 바꾸지 못했습니다.`,
    ],
    [
      (c) => `트로피 하나 증발… ${c.club}, ${c.opp} 벽 못 넘고 ${c.cup} 퇴장`,
      (c) => `${c.cup} ${c.stage}에서 ${c.score} 패배. 팬들은 컵대회 운영에 대한 아쉬움과 리그 집중론 사이에서 갑론을박 중입니다.`,
    ],
    [
      (c) => `"리그에 집중하라는 뜻?" ${c.club}, ${c.cup} ${c.stage} 탈락`,
      (c) => `${josa(c.opp, '이/가')} ${withRo(c.score)} 승리하며 다음 라운드에 올랐습니다. ${josa(c.club, '은/는')} 일정 부담을 덜게 됐지만 트로피 하나를 잃었습니다.`,
    ],
  ]),
  cup_exit_rotation: articles<CupStoryContext>('cup-a-rot', [
    [
      (c) => `[${c.cup} ${c.stage}] 로테이션 승부수 실패… ${c.club}, ${c.opp}에 ${c.score} 탈락`,
      (c) => `주축 ${c.rotated}명(${c.rotatedNames} 등)을 선발에서 제외한 ${josa(c.club, '이/가')} ${c.opp}에 패하며 ${c.cup} 무대에서 내려왔습니다. 선수 기용을 둘러싼 논쟁이 뜨겁습니다.`,
    ],
    [
      (c) => `"컵대회 버렸나" 주전 ${c.rotated}명 뺀 ${c.club}, ${c.cup} 탈락에 비판 쇄도`,
      (c) => `${c.rotatedNames} 등 핵심 자원을 아낀 선택이 ${c.score} 패배로 돌아왔습니다. 팬들은 리그 일정을 고려한 판단이었는지, 트로피를 포기한 도박이었는지를 두고 맞서고 있습니다.`,
    ],
    [
      (c) => `로테이션 도박의 대가… ${c.club}, ${c.cup} ${c.stage}서 ${c.opp}에 덜미`,
      (c) => `선발 명단에서 주축 ${c.rotated}명이 빠졌고, 결과는 ${c.score} 패배였습니다. 체력 안배라는 명분과 트로피 상실이라는 결과가 맞부딪혔습니다.`,
    ],
    [
      (c) => `${c.rotatedNames} 벤치 대기 속 ${c.club} ${c.cup} 탈락, 선수 기용 논란`,
      (c) => `${josa(c.opp, '을/를')} 상대로 힘을 아낀 ${josa(c.club, '은/는')} ${withRo(c.score)} 패했습니다. 리그 레이스가 이어지는 가운데 결과로 증명해야 할 부담이 커졌습니다.`,
    ],
  ]),
  other_champion: articles<CupStoryContext>('cup-a-och', [
    [
      (c) => `[${c.cup} 결승] ${c.winner}, ${c.loser} ${c.score} 꺾고 우승`,
      (c) => `${josa(c.winner, '이/가')} ${c.cup} 정상에 올랐습니다.${c.decider} 일찌감치 대회를 마친 ${josa(c.club, '은/는')} 리그 순위 싸움에 전념합니다.`,
    ],
    [
      (c) => `${c.cup} 트로피는 ${c.winner}에게… ${c.loser} 준우승`,
      (c) => `결승에서 ${josa(c.winner, '이/가')} ${withRo(c.score)} 웃었습니다.${c.decider} ${c.club} 팬들은 씁쓸한 마음으로 결승을 지켜봤습니다.`,
    ],
    [
      (c) => `${c.winner}, ${c.cup} 제패! 리그 ${c.winnerRank}위 팀의 컵 우승`,
      (c) => `리그 ${c.loserRank}위 ${josa(c.loser, '을/를')} 결승에서 꺾은 ${josa(c.winner, '이/가')} 트로피를 차지했습니다.${c.decider}`,
    ],
    [
      (c) => `${c.cup} 막 내렸다: 챔피언 ${c.winner}, 리그에서 만날 ${c.club}도 긴장`,
      (c) => `${josa(c.winner, '이/가')} ${josa(c.loser, '을/를')} ${withRo(c.score)} 제압하고 ${josa(c.cup, '을/를')} 품었습니다.${c.decider} 기세가 오른 우승팀과의 리그 맞대결도 관심을 모읍니다.`,
    ],
  ]),
};

// ═══════════════════════════════════════════════════════════════════════════
// 2) DOMESTIC CUP COMMUNITY COMMENT VOICE POOLS
// ═══════════════════════════════════════════════════════════════════════════

export type CupToneGroup = 'preview' | 'up' | 'down' | 'neutral';

type CupC = (c: CupStoryContext) => string;

const CUP_PREVIEW_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    (c) => `${c.cup} ${c.stage}까지 왔으면 무조건 트로피 들고 와야지. 풀전력 가자`,
    (c) => `${c.ourStar} 컨디션만 괜찮으면 이긴다. 난 믿는다`,
    (c) => `이번 주는 일 다 미뤄놨다 ㅋㅋ ${c.opp}전 본방 사수 간다`,
    () => `컵대회 단판은 기세 싸움임. 선제골만 넣으면 우리 거다`,
    () => `올 시즌 트로피 하나는 여기서 꼭 챙기자 제발`,
    (c) => `유니폼 세탁 완료, ${c.stage} 응원 준비 끝 ㅋㅋㅋ`,
    (c) => `${c.opp}? 리그에서 하던 대로만 하면 된다`,
    () => `단판 승부는 멘탈이다. 우리 애들 큰 경기 체질인 거 다들 알잖아`,
  ],
  rival: [
    (c) => `${c.opp} 팬인데 솔직히 ${c.oppStar}만 살아나면 해볼 만하다고 봄 ㅋ`,
    (c) => `${c.club} 팬들 김칫국 그만 마셔라 ${josa(c.stage, '은/는')} 순위표랑 상관없다`,
    (c) => `우리 ${josa(c.oppStar, '이/가')} 큰 경기 체질이라 쫄릴 텐데? ㅋㅋ`,
    (c) => `이번엔 다르다. ${josa(c.opp, '이/가')} ${c.cup} 들 차례임`,
    (c) => `${c.club} 수비 라인 뒷공간 다 분석 끝났다 ㅋ 각오해라`,
    () => `어차피 단판이라 이변 나오는 거 한순간임 ㅎㅎ`,
    () => `경기 끝나고도 그 자신감 유지하길 ㅋㅋ`,
    (c) => `${c.oppStar} 한 방이면 끝나는 경기다 기억해 둬라`,
  ],
  analyst: [
    (c) => `${c.oppStar} 전담 마크 붙이느냐 공간 지우기 하느냐가 승부처. 중원 숫자 싸움에서 밀리면 위험`,
    () => `단판 토너먼트는 선제골 팀이 압도적으로 유리함. 초반 20분 압박 강도가 핵심`,
    () => `연장까지 갈 수 있으니 교체 카드 아껴 두는 운영이 필요함`,
    (c) => `리그 ${c.userRank}위 vs ${c.oppRank}위 구도지만 컵대회는 체력·로테이션 변수가 더 큼`,
    () => `세트피스 한 방 조심해야 됨. 큰 경기일수록 코너킥 하나로 갈린다`,
    (c) => `${c.ourStar} 쪽으로 볼 몰아주는 패턴이 읽히면 막힌다. 반대 전환 패턴 섞어야 함`,
    () => `승부차기 대비해서 키커 순번 미리 짜두는 게 좋다`,
    () => `상대가 내려앉으면 측면 크로스보다 하프스페이스 침투가 답임`,
  ],
  meme: [
    (c) => `${c.stage} 전날 설레발 금지령 발동합니다 ㅋㅋㅋ 다들 입 닫아`,
    () => `벌써 우승 퍼레이드 동선 짜는 사람 있으면 자수해라 ㅋㅋ`,
    (c) => `${c.cup} 트로피 닦을 걸레 준비 완료 (설레발 아님)`,
    () => `내일 연차 낸 사람 손 ㅋㅋㅋ`,
    () => `치킨 두 마리 예약함. 이기면 축하, 지면 위로 치킨 ㅋㅋ`,
    () => `심장약 챙겨라 단판은 무조건 심장 쫄깃해진다`,
    () => `이 경기 지면 나 일주일 커뮤 안 들어온다 ㅋㅋ`,
    (c) => `${c.oppStar} 오늘 배탈 나게 해주세요 (진심)`,
  ],
};

const CUP_UP_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    () => `이게 우리 팀이다!!! 오늘 같은 날 때문에 축구 본다`,
    (c) => `${c.hero} 오늘 진짜 미쳤다. 평점 ${c.heroRating} 그 이상이었음`,
    () => `소리 지르다 목 쉬었다 ㅋㅋㅋ 이 맛에 컵대회 본다`,
    (c) => `${c.nextStep}!! 이 기세 그대로 가자`,
    () => `중계 끝나고도 하이라이트 열 번 돌려봤다 ㅠㅠ`,
    () => `우리 애들 큰 경기에서 안 쫄더라. 멘탈 진짜 성장했음`,
    () => `오늘 경기 보고 다시 반했다. 시즌권 연장 확정`,
    () => `이 기세면 리그도 컵도 다 먹는다 가즈아`,
    () => `다들 오늘은 그냥 즐겨라 ㅋㅋ 분석은 내일 하자`,
    (c) => `${c.score} 스코어 평생 기억할 듯`,
  ],
  rival: [
    (c) => `${c.opp} 팬인데 할 말이 없다… 오늘은 인정`,
    () => `우리 감독 오늘 라인업 보고 이미 불안했음 ㅠㅠ`,
    (c) => `${c.oppStar} 오늘 뭐 했냐 진짜… 결정적일 때 사라지네`,
    () => `운 좋게 이긴 거 가지고 너무 좋아하지 마라 ㅋ 다음엔 다르다`,
    () => `컵대회는 원래 이변 나오는 거임. 리그에서 보자`,
    () => `판정 몇 개 이상하던데 그건 그냥 넘어가냐?`,
    (c) => `${c.club} 축하는 해줌… 근데 이 기세 오래 못 간다 ㅋㅋ`,
    () => `오늘부로 우리 팀 커뮤 잠정 폐쇄합니다 ㅠ`,
    (c) => `솔직히 ${c.club} 오늘 경기력은 좋았다. 깔끔하게 졌음`,
    () => `우리 수비 왜 저렇게 허둥대냐… 보드진 각성해라`,
  ],
  analyst: [
    () => `승부처는 후반 교체였음. 템포 끌어올린 타이밍이 정확했다`,
    (c) => `${c.hero} 쪽에서 공격 전개가 계속 풀렸음. 상대 풀백이 끝까지 대응 못 함`,
    () => `중원 압박 위치를 한 칸 올린 게 효과 봤다. 상대 빌드업이 계속 끊김`,
    () => `리드 잡고 라인 내려서 버티는 운영까지 깔끔했음`,
    (c) => `${c.oppStar} 쪽으로 가는 패스 길을 먼저 끊은 게 컸다`,
    () => `세컨볼 회수가 확실히 좋았음. 그게 주도권으로 이어짐`,
    () => `토너먼트는 실점 안 하는 팀이 올라간다는 걸 보여준 경기`,
    () => `체력 안배 생각하면 다음 리그 경기 로테이션도 고민해야 함`,
    () => `상대가 라인 올렸을 때 뒷공간 한 번에 찌른 패턴이 제일 위협적이었음`,
    () => `끝까지 교체 카드 아껴 둔 운영이 돋보였다`,
  ],
  meme: [
    () => `오늘 치킨 뼈까지 씹어 먹음 ㅋㅋㅋㅋ`,
    (c) => `${c.opp} 팬들 단체로 로그아웃 ㅋㅋㅋ`,
    () => `방금 옆집에서 박수 소리 들림. 이웃도 우리 팬이었네 ㅋㅋ`,
    (c) => `${c.hero} 동상 세워야 됨 (진지)`,
    () => `기쁨의 무한 새로고침 중 ㅋㅋㅋ`,
    () => `경기 보다가 심박수 180 찍음 스마트워치가 걱정함`,
    (c) => `오늘만큼은 ${c.club} 팬이라 행복합니다 ㅋㅋ`,
    () => `내일 출근길 발걸음 가볍다~`,
    () => `트로피 닦이 출동 준비 ㅋㅋㅋ`,
    () => `하이라이트 BGM 뭐로 깔까 추천 받음 ㅋㅋ`,
  ],
};

const CUP_DOWN_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    () => `너무 아프다… 그래도 끝까지 응원한다`,
    (c) => `오늘은 잠 안 올 듯. ${c.cup} 트로피 진짜 들고 싶었는데`,
    () => `선수들 고개 숙이지 마라. 아직 리그 남았다`,
    (c) => `져도 우리 팀이다. 다음 시즌 ${c.cup} 다시 도전하자`,
    (c) => `이번 패배 꼭 갚자. ${c.opp} 이름 기억해둔다`,
    (c) => `${c.hero} 혼자 고군분투했는데 너무 안타깝다`,
    () => `눈물 나네… 그래도 박수 쳐줄 거다`,
    () => `이제 리그 하나만 보고 간다. 다 쏟아부어라`,
    () => `오늘은 욕하지 말고 쉬자. 내일부터 다시 응원`,
    (c) => `${c.cup} 탈락보다 선수들 표정이 더 마음 아프다`,
  ],
  rival: [
    (c) => `${c.opp} 팬입니다~ 오늘 잘 먹었습니다 ㅋㅋ`,
    () => `순위표 믿고 방심하더니 꼴좋다 ㅋㅋㅋ`,
    (c) => `${c.club} 팬들 경기 전 자신감 다 어디 갔냐 ㅋ`,
    (c) => `우리 ${c.oppStar} 클래스 봤지? 이게 진짜 에이스다`,
    () => `트레블 타령하던 사람들 지금 조용하네 ㅋㅋㅋ`,
    () => `컵대회 무시하면 이렇게 된다 교훈 얻어가라 ㅋ`,
    () => `미안한데 오늘 밤은 우리가 주인공이다 ㅎㅎ`,
    (c) => `${c.club} 수비 오늘 구멍 숭숭이던데 리그도 걱정해라 ㅋ`,
    () => `솔직히 이렇게 웃게 될 줄은 몰랐다 ㅎㅎ`,
    () => `오늘 우리 팀 커뮤 축제다 ㅋㅋ 놀러 와라`,
  ],
  analyst: [
    () => `선제 실점 이후 플랜 B가 안 보였음. 단판에서 이게 치명적`,
    () => `측면 공격만 고집하다 중앙 숫자 싸움에서 밀렸다`,
    (c) => `${c.oppStar} 견제가 느슨했음. 위험한 장면 대부분 거기서 나옴`,
    () => `교체 타이밍이 10분씩 늦었다. 체력 떨어진 게 눈에 보였음`,
    () => `리드 잡힌 뒤 무리하게 라인 올리다 역습 맞는 패턴 반복`,
    () => `빌드업 첫 패스가 계속 차단당함. 상대 전방 압박 대비가 부족했다`,
    () => `세트피스 수비 위치 선정이 엉망이었음. 큰 경기에서 이건 고쳐야 됨`,
    () => `컵 탈락이 오히려 리그 일정엔 숨통일 수 있음. 체력 관리로 바꿔 생각해야`,
    () => `점유율은 앞섰는데 박스 안 슈팅이 거의 없었다. 의미 없는 볼 돌리기`,
    () => `승부처에서 핵심 자원 활용을 더 과감하게 했어야 함`,
  ],
  meme: [
    () => `오늘 치킨 맛 하나도 안 났다… 반 남김 ㅠ`,
    (c) => `${c.cup} 트로피 닦던 걸레 조용히 내려놓습니다`,
    () => `설레발 친 사람 누구냐 당장 나와라 ㅋㅋㅋ ㅠㅠ`,
    () => `오늘부로 잠깐 축구 끊습니다 (내일 복귀 예정)`,
    () => `리모컨 던질 뻔했다 진짜`,
    (c) => `내일 ${c.opp} 팬 친구 얼굴 어떻게 보냐 ㅠ`,
    () => `괜찮아… 괜찮아… 리그 있잖아… (안 괜찮음)`,
    () => `이 경기 기억 삭제 버튼 어디 있냐`,
    () => `경기 끝나고 3분 동안 멍하니 천장만 봄`,
    () => `스마트워치가 스트레스 지수 최대라고 경고 보냄 ㅋㅋ ㅠ`,
  ],
};

const CUP_NEUTRAL_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    (c) => `${c.loser} 떨어진 거 보니까 컵대회는 진짜 모른다. 방심 금지`,
    () => `컵대회는 진짜 모른다. 우리도 방심하면 안 됨`,
    (c) => `${c.winner} 기세 무섭네. 리그에서 만나면 조심해야겠다`,
    () => `남의 팀 이변 보는 건 꿀잼인데 우리 팀 일이면 끔찍하겠다 ㅋㅋ`,
    (c) => `${c.winner} 저 팀 요즘 폼 진짜 좋더라`,
    () => `이래서 단판 토너먼트가 재밌는 거지`,
  ],
  rival: [
    (c) => `${c.loser} 팬인데 오늘 경기 그냥 삭제하고 싶다…`,
    () => `우리 감독 오늘 로테이션 왜 그렇게 돌렸냐 진짜`,
    (c) => `${c.winner} 상대로 이걸 지냐… 할 말이 없다`,
    () => `리그 순위 높으면 뭐 하냐 컵에서 이렇게 무너지는데`,
    (c) => `오늘부로 ${c.loser} 커뮤 초상집 ㅠㅠ`,
    (c) => `솔직히 ${c.winner} 오늘 잘하긴 했다 인정`,
  ],
  analyst: [
    (c) => `${c.winner}의 촘촘한 수비 블록이 제대로 먹혔다`,
    (c) => `순위 차이 ${c.rankGap}계단이 무색한 경기. 단판은 전술 준비가 전부`,
    (c) => `${josa(c.loser, '은/는')} 점유율만 높고 결정력이 없었다`,
    (c) => `토너먼트는 체력 관리 잘한 팀이 웃는다. ${c.winner} 운영이 영리했음`,
    () => `강팀일수록 컵대회 동기부여 관리가 어렵다는 걸 보여준 경기`,
    (c) => `${c.winner} 역습 전환 속도가 상위권 팀 못지않았다`,
  ],
  meme: [
    (c) => `오늘 자 ${c.cup} 최대 이변 ㅋㅋㅋ 팝콘 각`,
    (c) => `${c.loser} 팬들 지금 단체로 이불킥 중 ㅋㅋ`,
    () => `이래서 축구는 끝날 때까지 모른다니까 ㅋㅋ`,
    (c) => `${c.winner} 선수들 오늘 밤 회식 각이네 ㅋㅋ`,
    () => `남의 집 불구경이 제일 재밌다 ㅋㅋ`,
    () => `순위표: 나 뭐 했냐 ㅋㅋㅋ`,
  ],
};

function buildVoicePools<C>(
  prefix: string,
  lines: Record<StoryCommentVoice, readonly ((c: C) => string)[]>,
): Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]> {
  return {
    diehard: voiceLines(prefix, 'diehard', lines.diehard),
    rival: voiceLines(prefix, 'rival', lines.rival),
    analyst: voiceLines(prefix, 'analyst', lines.analyst),
    meme: voiceLines(prefix, 'meme', lines.meme),
  };
}

export const CUP_COMMENT_POOLS: Record<
  CupToneGroup,
  Record<StoryCommentVoice, readonly StoryCommentTemplate<CupStoryContext>[]>
> = {
  preview: buildVoicePools('cup-c-prev', CUP_PREVIEW_LINES),
  up: buildVoicePools('cup-c-up', CUP_UP_LINES),
  down: buildVoicePools('cup-c-down', CUP_DOWN_LINES),
  neutral: buildVoicePools('cup-c-neu', CUP_NEUTRAL_LINES),
};

export const CUP_KIND_TONE: Record<CupStoryKind, CupToneGroup> = {
  giant_kill_win: 'up',
  giant_kill_victim: 'down',
  other_upset: 'neutral',
  sf_preview: 'preview',
  sf_win: 'up',
  sf_loss: 'down',
  final_preview: 'preview',
  final_win: 'up',
  final_loss: 'down',
  shootout_win: 'up',
  shootout_loss: 'down',
  extra_time_win: 'up',
  extra_time_loss: 'down',
  cup_exit: 'down',
  cup_exit_rotation: 'down',
  other_champion: 'neutral',
};

// ═══════════════════════════════════════════════════════════════════════════
// 3) DOMESTIC CUP COMMUNITY BOARD POSTS
// ═══════════════════════════════════════════════════════════════════════════

export const CUP_POST_TEMPLATES: Record<'up' | 'down', readonly StoryPostTemplate<CupStoryContext>[]> = {
  up: [
    {
      id: 'cup-p-up-1',
      boardTag: '경기후기',
      title: (c) => `${c.cup} ${c.stage} ${c.opp}전 ${c.score} 후기 (스압 주의)`,
      body: (c) =>
        `${c.hero} 평점 ${c.heroRating} 받을 만했다. 단판이라 긴장했는데 큰 경기 운영이 확실히 늘었음. 결과는 ${c.nextStep}! 이 기세 그대로 가자`,
      comments: (c) => [
        { text: `후기 개추. ${c.hero} 오늘 진짜 미쳤음` },
        { text: `${c.opp} 팬들 오늘 조용하네 ㅋㅋ` },
        { text: `ㄴ 원래 지면 다 잠수 탐 ㅋㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-2',
      boardTag: '실시간',
      hotWeight: 2,
      title: (c) => `${c.cup} ${c.nextStep}!!! 다들 살아있냐 ㅋㅋㅋ`,
      body: (c) => `${c.opp}전 ${c.score}. 보는 내내 심장 터질 뻔했다. ${c.club} 팬 하길 잘했다 진짜`,
      comments: (c) => [
        { text: `살아있다 ㅋㅋㅋ 목은 죽었다` },
        { text: `${c.hero} 오늘 경기 하이라이트 무한 재생 중` },
        { text: `ㄴ 나도 ㅋㅋ 잠은 다 잤다`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-3',
      boardTag: '개념글',
      title: (c) => `[분석] ${josa(c.club, '이/가')} ${c.cup} ${c.stage}에서 ${josa(c.opp, '을/를')} 잡은 3가지 이유`,
      body: (c) =>
        `1. ${c.oppStar} 쪽 패스 길 차단 2. ${c.hero} 중심의 빠른 전환 3. 교체 타이밍. 단판 토너먼트는 이렇게 이기는 거다`,
      comments: () => [
        { text: `정리 깔끔하다 개추` },
        { text: `3번 ㅇㅈ 교체 들어간 뒤로 흐름 완전 바뀜` },
        { text: `ㄴ 다음 경기도 이 패턴이면 무조건 간다`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-4',
      boardTag: '갈드컵',
      title: (c) => `${c.cup} ${c.nextStep}했는데 아직도 우리 팀 거품이라는 사람?`,
      body: (c) => `${c.opp} 상대로 ${c.score}. 큰 경기에서 결과로 증명했는데 아직도 거품 타령하면 그냥 억까임`,
      comments: (c) => [
        { text: `거품론자들 오늘 다 숨었음 ㅋㅋ` },
        { text: `${c.opp} 팬인데 오늘은 인정한다` },
        { text: `ㄴ 오 훈훈하네 ㅋㅋ 리그에서 보자`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-5',
      boardTag: '속보',
      title: (c) => `[속보] ${c.club}, ${c.cup} ${c.stage} 승리… ${c.opp} 커뮤 반응 모음.txt`,
      body: (c) => `"감독 나가라" "${c.oppStar} 뭐 했냐" "오늘부로 컵대회 안 봄" ㅋㅋㅋ ${c.score} 결과에 상대 커뮤 지금 난리 났다`,
      comments: () => [
        { text: `남의 집 불구경이 제일 재밌다 ㅋㅋㅋ` },
        { text: `너무 놀리지 마라 업보 돌아온다` },
        { text: `ㄴ ㄹㅇ 설레발은 금지 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-6',
      boardTag: '경기후기',
      title: (c) => `${c.cup} ${c.stage} 보고 왔다 ㅠㅠ 아직도 손 떨림`,
      body: (c) => `${c.score} 끝나는 휘슬 울리는 순간 옆 사람이랑 껴안음 ㅋㅋ ${c.ambition}`,
      comments: () => [
        { text: `부럽다 ㅠㅠ 다음엔 나도 간다` },
        { text: `이 맛에 축구 보는 거지` },
        { text: `ㄴ 다음 라운드 응원 같이 가자`, isReply: true },
      ],
    },
  ],
  down: [
    {
      id: 'cup-p-down-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (c) => `${c.cup} ${c.stage} 탈락… 다들 괜찮냐`,
      body: (c) => `${c.opp}한테 ${c.score}. 트로피 하나 날아간 게 아직 실감이 안 난다. 리그라도 꼭 잡자`,
      comments: () => [
        { text: `안 괜찮다 ㅠㅠ 오늘은 그냥 잔다` },
        { text: `리그에 올인하면 된다 고개 들자` },
        { text: `ㄴ ㅇㅇ 일정 하나 줄었다고 생각하자`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-2',
      boardTag: '갈드컵',
      title: (c) => `컵대회 탈락 감독 책임이냐 선수 책임이냐 (${c.opp}전 ${c.score})`,
      body: () => `교체 타이밍은 감독, 결정력은 선수. 솔직히 반반이라고 본다. 너네 생각은?`,
      comments: () => [
        { text: `감독 7 선수 3. 플랜 B가 안 보였음` },
        { text: `선수들 몸이 무거워 보이던데 체력 관리 문제임` },
        { text: `ㄴ 결국 그것도 감독 몫 아니냐 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-3',
      boardTag: '개념글',
      title: (c) => `[분석] ${c.cup} ${c.stage} 패배 원인 정리`,
      body: (c) =>
        `내가 본 패배 원인: 1. 선제 실점 후 플랜 B 부재 2. ${c.oppStar} 쪽 견제가 느슨 3. 교체가 늦음. 리그에서 같은 실수 반복하면 안 된다`,
      comments: () => [
        { text: `2번 ㄹㅇ 거기서 계속 뚫렸음` },
        { text: `정리 개추. 리그에서는 고치자` },
        { text: `ㄴ 전술 노출도도 한 번 체크해 봐야 됨`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-4',
      boardTag: '경기후기',
      title: (c) => `${c.opp}전 보고 잠이 안 온다… ${c.score}`,
      body: (c) => `${c.hero} 혼자 고군분투하는데 너무 짠하더라. 다음 시즌 ${josa(c.cup, '은/는')} 꼭 끝까지 가자`,
      comments: () => [
        { text: `나도 잠 못 잠 ㅠㅠ` },
        { text: `선수들 표정 보니까 더 마음 아프더라` },
        { text: `ㄴ 리그에서 웃자 제발`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-5',
      boardTag: '속보',
      title: (c) => `[속보] ${c.club} ${c.cup} 탈락에 커뮤 초상집… 책임론 점화`,
      body: (c) => `${c.opp} 상대 ${c.score} 패배 이후 게시판이 불타는 중. 감독 경질론부터 선수단 정신론까지 의견이 갈린다`,
      comments: () => [
        { text: `경질은 오버다 리그 성적 보고 판단하자` },
        { text: `오늘은 욕해도 된다 그만큼 아팠다` },
        { text: `ㄴ 내일이면 또 갓독님 할 거면서 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-6',
      boardTag: '실시간',
      title: (c) => `솔직히 ${c.cup} 탈락이 리그엔 득일 수도 있지 않냐`,
      body: () => `일정 하나 줄었으니 체력 관리 측면에선 나쁘지 않음. 물론 트로피 날아간 건 아프다`,
      comments: () => [
        { text: `정신승리 같지만 맞는 말이긴 함` },
        { text: `트로피는 트로피다… 아프다` },
        { text: `ㄴ 리그 우승하면 다 잊힌다 ㅋㅋ`, isReply: true },
      ],
    },
  ],
};

// ═══════════════════════════════════════════════════════════════════════════
// 4) TITLE RACE (SIX-POINTER) ARTICLES
// ═══════════════════════════════════════════════════════════════════════════

export type TitleStoryKind =
  | 'six_preview'
  | 'six_win'
  | 'six_draw'
  | 'six_loss'
  | 'retake_first'
  | 'stretch_away'
  | 'chaser_closing'
  | 'magic_number'
  | 'title_clinched'
  | 'final_day_title'
  | 'final_day_heartbreak';

export const TITLE_ARTICLE_TEMPLATES: Record<TitleStoryKind, readonly StoryArticleTemplate<TitleRaceContext>[]> = {
  six_preview: articles<TitleRaceContext>('trc-a-prv', [
    [
      (t) => `[빅매치 프리뷰] ${t.matchRound}R ${t.club} vs ${t.rival}, 우승 향방 가를 '승점 6점' 전쟁`,
      (t) => `${t.rank}위 ${josa(t.club, '과/와')} ${t.rivalRank}위 ${josa(t.rival, '이/가')} 맞붙습니다. ${t.gapLine} 최근 5경기 ${t.club} ${t.form}, ${t.rival} ${t.rivalForm}. 경계 대상은 ${t.rivalStar}(${t.rivalStarStat})입니다.`,
    ],
    [
      (t) => `${t.gapTag} 선두 싸움, ${t.club}-${t.rival} 정면충돌… 키맨은 ${t.rivalStar}`,
      (t) => `우승 경쟁의 분수령이 될 맞대결입니다. ${t.gapLine} ${t.rival}의 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '과/와')} ${t.club}의 ${t.ourStar}(${t.ourStarStat})의 에이스 대결에 시선이 쏠립니다.`,
    ],
    [
      (t) => `"이기면 굳히기, 지면 혼전" ${t.club}, ${josa(t.rival, '과/와')} 운명의 맞대결`,
      (t) => `${t.matchRound}R 최대 빅매치입니다. ${t.gapLine} 최근 흐름은 ${t.club} ${t.form} 대 ${t.rival} ${t.rivalForm}. 남은 ${t.remaining}경기 우승 레이스의 판도가 이 한 경기로 요동칠 수 있습니다. 경계 대상은 ${t.rivalStar}(${t.rivalStarStat}).`,
    ],
    [
      (t) => `${t.rival} 에이스 ${t.rivalStar} 경계령… ${t.club}, 우승 경쟁자와 단두대 매치`,
      (t) => `${josa(t.rivalStarStat, '을/를')} 기록 중인 ${josa(t.rivalStar, '이/가')} 최대 위협입니다. ${t.gapLine} 승점 6점이 걸린 경기에서 ${josa(t.club, '이/가')} 웃을 수 있을지 주목됩니다.`,
    ],
    [
      (t) => `순위표가 요동친다: ${t.rank}위 ${t.club} vs ${t.rivalRank}위 ${t.rival}, 최근 폼은 ${t.form} 대 ${t.rivalForm}`,
      (t) => `${t.gapLine} 상위권 직접 맞대결은 승점 3점 이상의 의미를 가집니다. ${t.rival}의 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '을/를')} 막고 ${t.ourStar}(${t.ourStarStat})의 발끝이 살아나야 합니다.`,
    ],
  ]),
  six_win: articles<TitleRaceContext>('trc-a-win', [
    [
      (t) => `[우승 경쟁] ${t.club}, 직접 경쟁자 ${t.rival} ${t.score} 제압… 승점 6점짜리 승리`,
      (t) => `${t.hero}(평점 ${t.heroRating})의 활약 속에 우승 경쟁자를 꺾었습니다. ${t.gapLine} 남은 ${t.remaining}경기, 우승 레이스의 흐름이 바뀌었습니다.`,
    ],
    [
      (t) => `"이게 우승 경쟁팀의 품격" ${t.club}, ${josa(t.rival, '과/와')}의 빅매치 ${t.score} 승리`,
      (t) => `상위권 맞대결에서 승점 3점을 챙겼습니다. ${t.gapLine} 현재 ${josa(t.club, '은/는')} ${t.rank}위(승점 ${t.points})입니다.`,
    ],
    [
      (t) => `${t.hero} 날고 ${t.club} 웃었다, ${t.rival}전 ${t.score} 승`,
      (t) => `${t.rival}의 ${josa(t.rivalStar, '을/를')} 앞세운 공세를 견뎌내고 결과를 가져왔습니다. ${t.gapLine}`,
    ],
    [
      (t) => `선두 경쟁 분수령서 웃은 ${t.club}… ${t.rival} 팬덤 침묵`,
      (t) => `${t.score} 승리로 ${josa(t.club, '은/는')} 우승 경쟁의 흐름을 바꿨습니다. ${t.gapLine}`,
    ],
  ]),
  six_draw: articles<TitleRaceContext>('trc-a-drw', [
    [
      (t) => `[우승 경쟁] ${t.club} vs ${t.rival}, ${t.score} 무승부… 승점 1점씩 나눠 가져`,
      (t) => `치열한 공방 끝에 누구도 웃지 못했습니다. ${t.gapLine} 남은 ${t.remaining}경기에서 우승 경쟁은 계속됩니다.`,
    ],
    [
      (t) => `팽팽했던 빅매치, 승자는 없었다… ${t.club}-${t.rival} ${t.score}`,
      (t) => `${t.hero}(평점 ${t.heroRating})${pt(t.hero, '이/가')} 분전했지만 승부를 가르지 못했습니다. ${t.gapLine}`,
    ],
    [
      (t) => `한 발도 물러서지 않았다, ${t.club}·${t.rival} 우승 경쟁 ${t.score} 무승부`,
      (t) => `상위권 맞대결은 무승부로 끝났습니다. ${t.gapLine} 순위 싸움은 다음 라운드로 이어집니다.`,
    ],
    [
      (t) => `"아쉬움 반 안도 반" ${t.club}, ${t.rival}전 ${t.score} 무승부`,
      (t) => `승점 6점짜리 경기에서 1점을 나눠 가졌습니다. ${t.gapLine} 현재 ${josa(t.club, '은/는')} ${t.rank}위입니다.`,
    ],
  ]),
  six_loss: articles<TitleRaceContext>('trc-a-los', [
    [
      (t) => `[우승 경쟁] ${t.club}, ${t.rival}에 ${t.score} 패배… 추격 허용`,
      (t) => `직접 경쟁자와의 맞대결에서 승점 3점을 내줬습니다. ${t.gapLine} 남은 ${t.remaining}경기에서 반등이 필요합니다.`,
    ],
    [
      (t) => `뼈아픈 맞대결 패배, ${t.club} 우승 레이스 빨간불`,
      (t) => `${josa(t.rival, '을/를')} 상대로 ${withRo(t.score)} 졌습니다. ${t.gapLine} 최근 5경기 흐름은 ${t.form}입니다.`,
    ],
    [
      (t) => `${t.rival} 기세 올랐다… ${t.club}, 승점 6점짜리 경기서 ${t.score} 무릎`,
      (t) => `${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '을/를')} 앞세운 ${josa(t.rival, '이/가')} 웃었습니다. ${t.gapLine}`,
    ],
    [
      (t) => `${t.club}, ${t.rival}전 ${t.score} 패배… 순위표 ${t.rank}위`,
      (t) => `상위권 맞대결 패배로 우승 경쟁이 더 혼전으로 빠졌습니다. ${t.gapLine} 팬들은 다음 경기 반등을 외치고 있습니다.`,
    ],
  ]),
  retake_first: articles<TitleRaceContext>('trc-a-rtk', [
    [
      (t) => `[순위 변동] ${t.club}, ${t.round}R 선두 탈환! ${t.prevLeader} 끌어내렸다`,
      (t) => `${josa(t.club, '이/가')} ${t.round}라운드 결과로 리그 1위 자리를 되찾았습니다. 2위 ${josa(t.chaser, '과/와')}의 격차는 ${t.leadTag}. 승점 ${t.points}점입니다.`,
    ],
    [
      (t) => `왕좌 복귀! ${t.club}, ${t.prevLeader} 밀어내고 1위 등극`,
      (t) => `치열했던 선두 싸움에서 다시 앞서기 시작했습니다. 현재 승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}입니다.`,
    ],
    [
      (t) => `순위표 맨 위에 다시 ${t.club}… 승점 ${withRo(t.points)} 선두`,
      (t) => `${t.round}R 종료 기준 ${josa(t.club, '이/가')} 1위로 올라섰습니다. 최근 5경기 ${t.form}의 상승세가 순위로 이어졌습니다.`,
    ],
    [
      (t) => `"제자리 찾았다" ${t.club}, ${t.round}R 선두 탈환에 팬덤 축제`,
      (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 중심으로 다시 우승 레이스 선두에 섰습니다. 2위 ${josa(t.chaser, '과/와')}의 격차는 ${t.leadTag}입니다.`,
    ],
  ]),
  stretch_away: articles<TitleRaceContext>('trc-a-str', [
    [
      (t) => `[독주 체제] ${t.club}, 2위 ${josa(t.chaser, '과/와')} 격차 ${t.lead}점으로 벌렸다`,
      (t) => `${t.round}R 종료 기준 ${josa(t.club, '은/는')} 승점 ${t.points}점으로 선두를 질주하고 있습니다. 남은 ${t.remaining}경기, 추격자들의 발걸음이 무거워졌습니다.`,
    ],
    [
      (t) => `"따라올 테면 따라와 봐" ${t.club}, 선두 독주 ${t.lead}점 차`,
      (t) => `최근 5경기 ${t.form}. 꾸준한 승점 쌓기로 2위 ${josa(t.chaser, '과/와')}의 간격을 넓혔습니다.`,
    ],
    [
      (t) => `격차 ${t.lead}점! ${t.club}, ${t.round}R 현재 리그 독주`,
      (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 앞세운 ${josa(t.club, '이/가')} 우승 레이스의 주도권을 단단히 쥐었습니다. 2위는 ${t.chaser}입니다.`,
    ],
    [
      (t) => `우승 레이스 한쪽으로 기운다, ${t.club} ${t.lead}점 차 선두`,
      (t) => `${t.remaining}경기를 남긴 시점에서 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차. 남은 과제는 부상 관리와 집중력 유지입니다.`,
    ],
  ]),
  chaser_closing: articles<TitleRaceContext>('trc-a-chs', [
    [
      (t) => `[추격 허용] ${t.chaser}, 선두 ${t.club} 턱밑까지… ${t.leadTag}`,
      (t) => `${t.round}R 결과로 선두와 2위의 간격이 좁혀졌습니다. ${josa(t.club, '은/는')} 승점 ${t.points}점, ${josa(t.chaser, '은/는')} 승점 ${t.rivalPoints}점입니다.`,
    ],
    [
      (t) => `선두 ${t.club} 흔들린다… ${josa(t.chaser, '과/와')} ${t.leadTag}`,
      (t) => `최근 5경기 ${t.form}. ${t.chaser}의 추격이 거세지며 우승 레이스가 다시 안갯속으로 빠졌습니다.`,
    ],
    [
      (t) => `"숨소리가 들린다" ${t.chaser}, 선두 ${t.club} 맹추격`,
      (t) => `${t.chaser}의 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '이/가')} 추격의 선봉에 섰습니다. 선두와의 격차는 ${t.leadTag}입니다.`,
    ],
    [
      (t) => `안심할 때 아니다, ${t.club}-${t.chaser} 격차 좁혀져`,
      (t) => `남은 ${t.remaining}경기, ${josa(t.club, '은/는')} ${t.leadTag}의 리드를 지켜내야 합니다. 작은 실수 하나가 순위를 뒤집을 수 있습니다.`,
    ],
  ]),
  magic_number: articles<TitleRaceContext>('trc-a-mgc', [
    [
      (t) => `[매직넘버 ${t.magic}] ${t.club}, 리그 우승까지 카운트다운 시작`,
      (t) => `${t.round}R 종료 기준 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차. 남은 경기에서 ${josa(t.club, '이/가')} 얻는 승점과 ${josa(t.chaser, '이/가')} 잃는 승점의 합이 ${t.magic}점에 이르면 우승이 확정됩니다.`,
    ],
    [
      (t) => `매직넘버 ${t.magic}! ${t.club}, 우승 트로피가 손에 잡힌다`,
      (t) => `승점 ${t.points}점의 ${josa(t.club, '이/가')} 남은 ${t.remaining}경기에서 매직넘버 ${josa(String(t.magic), '을/를')} 지워나갑니다. 2위 ${josa(t.chaser, '은/는')} 승점 ${t.rivalPoints}점입니다.`,
    ],
    [
      (t) => `${t.remaining}경기 남기고 매직넘버 ${t.magic}… ${t.club} 우승 시계 빨라진다`,
      (t) => `최근 5경기 ${t.form}의 흐름이 이어진다면 조기 우승 확정도 가능합니다. 추격자는 ${t.chaser}(승점 ${t.rivalPoints})입니다.`,
    ],
    [
      (t) => `"이제 남은 건 ${t.magic}점" ${t.club} 팬덤, 우승 카운트다운 돌입`,
      (t) => `선두 ${josa(t.club, '과/와')} 2위 ${t.chaser}의 격차는 ${t.lead}점, 매직넘버는 ${t.magic}입니다. ${t.ourStar}(${t.ourStarStat})의 발끝에 우승 확정 시점이 달려 있습니다.`,
    ],
  ]),
  title_clinched: articles<TitleRaceContext>('trc-a-clc', [
    [
      (t) => `🏆 [리그 우승 확정] ${t.club}, ${t.clinchTag} 정상 등극!`,
      (t) => `${josa(t.club, '이/가')} ${t.round}R 결과로 리그 우승을 확정했습니다. 승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차입니다.`,
    ],
    [
      (t) => `${t.club}, ${t.round}R 리그 우승 확정! 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차`,
      (t) => `더 이상 누구도 따라올 수 없습니다. ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 중심으로 쌓아 올린 승점 ${t.points}점이 트로피로 돌아왔습니다.`,
    ],
    [
      (t) => `"왕관의 주인" ${t.club}, 승점 ${withRo(t.points)} 리그 제패`,
      (t) => `${t.clinchTag} 우승을 확정한 ${josa(t.club, '이/가')} 리그 챔피언에 올랐습니다. 팬들은 경기장 안팎에서 우승을 자축했습니다.`,
    ],
    [
      (t) => `리그 챔피언 ${t.club}! ${josa(t.ourStar, '을/를')} 앞세워 ${t.clinchTag} 트로피 확정`,
      (t) => `${t.round}R 종료 기준 승점 ${t.points}점. ${t.chaser}의 추격을 끝내 뿌리치고 우승을 확정했습니다.`,
    ],
  ]),
  final_day_title: articles<TitleRaceContext>('trc-a-fdt', [
    [
      (t) => `🏆 [최종전 대역전] ${t.club}, 마지막 라운드서 ${t.prevLeader} 제치고 리그 우승!`,
      (t) => `시즌 마지막 날 순위표가 뒤집혔습니다. ${josa(t.club, '이/가')} 승점 ${t.points}점으로 1위에 오르며 극적인 우승을 차지했습니다.`,
    ],
    [
      (t) => `각본 없는 드라마! ${t.club}, 최종 라운드 뒤집기로 정상 등극`,
      (t) => `최종전 전까지 선두였던 ${josa(t.prevLeader, '을/를')} 마지막 순간에 넘어섰습니다. 최종 승점 ${t.points}점입니다.`,
    ],
    [
      (t) => `"끝날 때까지 끝난 게 아니다" ${t.club}, 최종전 역전 우승`,
      (t) => `${t.hero}(평점 ${t.heroRating})${pt(t.hero, '이/가')} 마지막 경기의 주인공이 됐습니다. ${josa(t.club, '은/는')} 최종 라운드에서 1위로 올라서며 우승을 확정했습니다.`,
    ],
    [
      (t) => `${t.prevLeader} 팬들 오열… ${t.club}, 시즌 마지막 날 1위 탈환하며 우승`,
      (t) => `우승의 향방은 최종 라운드에서야 결정됐습니다. ${josa(t.club, '이/가')} 승점 ${t.points}점으로 리그 정상에 섰습니다.`,
    ],
  ]),
  final_day_heartbreak: articles<TitleRaceContext>('trc-a-fdh', [
    [
      (t) => `[최종전 비극] ${t.club}, 마지막 라운드서 ${t.rival}에 1위 내줘… 준우승`,
      (t) => `최종전 전까지 선두였던 ${t.club}의 순위가 마지막 날 뒤집혔습니다. ${t.gapLine}`,
    ],
    [
      (t) => `다 잡은 트로피 놓쳤다, ${t.club} 최종 라운드 역전 허용`,
      (t) => `${josa(t.rival, '이/가')} 시즌 마지막 날 1위로 올라섰습니다. ${josa(t.club, '은/는')} 승점 ${t.points}점으로 2위에 머물렀습니다.`,
    ],
    [
      (t) => `"한 경기가 모든 걸 바꿨다" ${t.club}, 시즌 마지막 날 선두 뺏기며 2위`,
      (t) => `최종 라운드 결과로 우승 트로피의 주인이 바뀌었습니다. ${t.gapLine}`,
    ],
    [
      (t) => `${t.rival} 극적 역전 우승… ${t.club} 팬덤 망연자실`,
      (t) => `마지막 경기까지 선두를 지켰던 ${josa(t.club, '은/는')} 최종전에서 ${t.rival}에게 1위 자리를 내줬습니다.`,
    ],
  ]),
};

// ═══════════════════════════════════════════════════════════════════════════
// 5) TITLE RACE COMMUNITY COMMENT VOICE POOLS
// ═══════════════════════════════════════════════════════════════════════════

export type TitleToneGroup = 'preview' | 'up' | 'down' | 'crown' | 'heartbreak';

type TrC = (t: TitleRaceContext) => string;

const TITLE_PREVIEW_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    (t) => `이번 ${t.rival}전 이기면 우승 반은 먹고 들어간다. 무조건 승리`,
    (t) => `${t.ourStar} 믿는다. 큰 경기에서 해줄 선수임`,
    (t) => `최근 폼 ${t.form}인데 기세 그대로 가자`,
    () => `승점 6점짜리 경기다. 선수들 다 알 거다`,
    () => `이번 주 내내 이 경기만 기다렸다`,
    () => `홈이든 원정이든 상관없다 이기기만 하면 된다`,
    (t) => `${t.rival} 상대로 지는 건 상상도 하기 싫다`,
    () => `우승하려면 이런 경기 잡아야 함. 피할 수 없는 경기`,
    (t) => `${t.round}R까지 버텨온 거 이 한 경기로 증명하자`,
    () => `응원가 연습 다시 했다 ㅋㅋ 목 아껴놓는 중`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데 우리 최근 폼 ${t.rivalForm} 보고도 자신 있냐? ㅋ`,
    (t) => `${josa(t.rivalStar, '이/가')} 이번에도 해결해 줄 거다. 각오해라`,
    () => `이번 맞대결로 순위 뒤집는다. 기억해둬라`,
    (t) => `${t.club} 팬들 순위표 캡처해 둬라. 다음 주엔 바뀌어 있을 테니 ㅋㅋ`,
    (t) => `솔직히 너희 수비로 ${t.rivalStar} 못 막는다`,
    () => `우승 경쟁은 이제부터 시작이다 ㅋ 쫄리지?`,
    () => `이번엔 우리가 웃는다. 내기해도 됨`,
    () => `빅매치 앞두고 너네 커뮤 벌써 불안해하는 거 다 보인다 ㅋㅋ`,
    () => `우리 감독이 이런 경기 준비는 기가 막히게 함`,
    (t) => `${t.club} 상대로 질 생각 1도 없음 ㅎㅎ`,
  ],
  analyst: [
    (t) => `${t.rivalStar}(${t.rivalStarStat}) 동선 차단이 1순위. 수미 한 명은 거기 붙여야 함`,
    (t) => `최근 5경기 ${t.form} 대 ${t.rivalForm}. 기세는 결과로도 보인다`,
    () => `우승 경쟁 맞대결은 무승부도 나쁘지 않은 결과일 수 있음. 리스크 관리가 핵심`,
    (t) => `${t.gapTag} 구도라 이기는 팀이 흐름 가져감. 초반 압박 강도 봐야 함`,
    () => `풀백 뒷공간 커버가 관건. 측면 오버래핑 한 번에 무너질 수 있다`,
    (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '이/가')} 얼마나 자유롭게 볼 받느냐가 승부처`,
    () => `빅매치는 세트피스 한 방으로 갈리는 경우가 많다. 키커 정확도 중요`,
    (t) => `남은 ${t.remaining}경기 생각하면 이 경기 결과가 순위 싸움 분수령임`,
    () => `전술 노출도 관리 차원에서 포메이션 변주 한 번 줄 타이밍`,
    () => `후반 60분 이후 교체 카드 싸움이 결과를 가를 듯`,
  ],
  meme: [
    () => `이번 주말은 약속 다 취소다 ㅋㅋ 빅매치 데이`,
    () => `심장약, 치킨, 맥주 3종 세트 준비 완료`,
    () => `경기 전날 설레발 치는 사람은 강퇴합니다 ㅋㅋ`,
    (t) => `${t.rival} 팬 친구랑 내기 걸었다. 지면 상대 팀 유니폼 입고 출근함 ㅠ`,
    () => `벌써 손에 땀 난다 ㅋㅋㅋ 아직 경기 시작도 안 했는데`,
    () => `오늘 밤 커뮤 서버 터질 듯 ㅋㅋ`,
    (t) => `${t.rivalStar} 오늘 늦잠 자게 해주세요 제발`,
    () => `이 경기 보고 수명 3년 줄어들 예정`,
    () => `빅매치 전 단체 기도회 모집합니다 ㅋㅋ`,
    () => `우리 엄마도 이번 경기는 같이 본다고 함 ㅋㅋㅋ`,
  ],
};

const TITLE_UP_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `이게 우승 경쟁하는 팀의 경기력이다`,
    (t) => `${t.hero} 오늘 진짜 왕이었다`,
    () => `이 분위기 그대로 끝까지 간다. 트로피 들자`,
    (t) => `${t.round}R까지 왔다. 이제 한 경기 한 경기가 결승이다`,
    () => `선수들 진짜 고맙다. 이런 날 때문에 응원한다`,
    (t) => `승점 ${t.points}점! 숫자만 봐도 배부르다`,
    () => `우승 경쟁 이런 맛에 하는 거지 ㅠㅠ`,
    () => `우리 애들 큰 경기에서 안 쫄더라. 진짜 강해졌다`,
    (t) => `${t.ourStar} 없었으면 어쩔 뻔했냐`,
    (t) => `남은 ${t.remaining}경기도 이대로만 하자`,
    () => `오늘부터 행복 회로 풀가동한다 ㅋㅋ`,
    () => `순위표 캡처해서 배경화면 했다`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데 오늘은 진짜 할 말이 없다…`,
    () => `우리 감독 지금 무슨 생각하는지 모르겠다 ㅠㅠ`,
    (t) => `${t.rivalStar} 혼자로는 안 된다는 게 증명됨`,
    () => `아직 안 끝났다. 남은 경기에서 뒤집는다`,
    () => `운빨 축구 오래 못 간다 ㅋ 두고 보자`,
    () => `우리 커뮤 지금 초상집이다 ㅠ 보드진 사퇴하라`,
    (t) => `솔직히 ${t.club} 요즘 너무 잘하긴 한다. 인정할 건 인정`,
    () => `순위표 보기 싫어서 앱 지웠다`,
    () => `판정 한두 개만 달랐어도 결과 달랐다 진짜`,
    (t) => `${t.club} 팬들 너무 좋아하지 마라. 시즌 아직 ${t.remaining}경기 남음`,
    () => `이 흐름이면 솔직히 쉽지 않네… 그래도 끝까지 본다`,
    () => `우리 팀 이적시장 때 뭐 했냐… 다 거기서 갈렸다`,
  ],
  analyst: [
    (t) => `남은 ${t.remaining}경기, 오늘 같은 운영이면 우승 레이스 주도권 가져간다`,
    (t) => `${t.hero} 중심으로 공격 전개 패턴이 완성 단계. 상대가 알아도 못 막는 수준`,
    () => `후반 실점 관리 능력이 우승팀과 아닌 팀의 차이임. 오늘 그게 보였다`,
    () => `득실차까지 챙기는 경기 운영이 좋다. 막판 타이브레이커 대비됨`,
    () => `연속 경기 일정 고려하면 다음 라운드 로테이션이 핵심 과제`,
    () => `상위권 맞대결에서 승점 챙기는 팀이 결국 우승함`,
    () => `전술 노출도 쌓이는 시점이니 포메이션 변주 한 번은 필요`,
    (t) => `${t.ourStar} 의존도가 높아서 부상 리스크 관리가 최대 변수`,
    () => `중원 장악력이 시즌 초반보다 확실히 올라왔음`,
    () => `상위권 경쟁팀들 압박감 확 커졌을 거다. 이게 심리전임`,
    () => `공수 밸런스가 안정적이다. 우승 레이스 체력전 준비됨`,
    (t) => `최근 5경기 ${t.form}. 폼이 꺾이지 않는 게 제일 무섭다`,
  ],
  meme: [
    () => `오늘 치킨 두 마리 각 ㅋㅋㅋ`,
    (t) => `${t.rival} 팬들 단체로 잠수 ㅋㅋㅋ`,
    () => `순위표 새로고침만 50번 함 ㅋㅋ 볼 때마다 기분 좋음`,
    (t) => `${t.hero} 오늘부로 우리 동네 이장님 추대`,
    () => `행복해서 잠이 안 온다 ㅋㅋ 내일 출근 어떡하냐`,
    () => `설레발 아님. 그냥 기분이 좋을 뿐임 ㅋㅋ`,
    () => `우승 짤 미리 저장해 둔 사람 손 ㅋㅋㅋ`,
    () => `스마트워치가 오늘 운동한 줄 앎 ㅋㅋ 심박수 폭발`,
    (t) => `${t.rival} 팬 친구한테 카톡 보냈는데 읽씹당함 ㅋㅋㅋ`,
    () => `오늘 밤 하이라이트 무한 재생 확정`,
    () => `커뮤 분위기 너무 좋아서 무섭다 ㅋㅋ 액땜하자`,
    () => `순위표 액자 맞추러 간다 ㅋㅋㅋ`,
  ],
};

const TITLE_DOWN_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `아직 안 끝났다. 고개 들어라`,
    () => `오늘 결과는 아프지만 다음 경기에서 바로 갚자`,
    () => `우승 경쟁 원래 이렇게 피 말리는 거다. 버티자`,
    (t) => `${t.ourStar} 믿는다. 반드시 반등한다`,
    () => `흔들리지 말자. 시즌은 끝까지 가봐야 안다`,
    () => `욕할 시간에 응원 한 번 더 하자`,
    () => `이번 주 훈련장에서 다들 독기 품었으면 좋겠다`,
    () => `선수들도 제일 속상할 거다. 박수 쳐주자`,
    () => `다음 경기 무조건 이겨서 분위기 바꾸자`,
    (t) => `그래도 ${t.round}R까지 우승 경쟁하고 있는 게 어디냐`,
  ],
  rival: [
    (t) => `${t.rival} 팬입니다 ㅋㅋ 이제 진짜 우승 경쟁 시작이다`,
    (t) => `${t.club} 팬들 설레발 치던 거 어디 갔냐 ㅋㅋ`,
    (t) => `우리 ${t.rivalStar} 보고 배워라 이게 클래스다 ㅋ`,
    () => `거품 빠지는 소리 들린다~ ㅋㅋㅋ`,
    () => `순위표 다시 봐라. 숨소리 들리지? ㅋㅋ`,
    () => `우승은 꾸준한 팀이 하는 거다 ㅎㅎ`,
    (t) => `${t.club} 요즘 폼 ${t.form} 실화냐 ㅋㅋ`,
    () => `이제 쫄리지? 우리 팀 지금 기세 장난 아니다 ㅋㅋ`,
    () => `너네 커뮤 분위기 보러 왔다 ㅋㅋ 초상집이네`,
    () => `벌써 트로피 닦던 사람들 걸레 내려놔라 ㅋ`,
  ],
  analyst: [
    (t) => `최근 5경기 ${t.form}. 폼 하락이 결과로 보인다. 로테이션 점검 필요`,
    () => `상위권 경쟁에서 승점 관리 실패가 제일 뼈아픔`,
    () => `전술 노출도 쌓인 상태에서 같은 패턴 반복하면 계속 읽힌다`,
    (t) => `공격 루트가 ${t.ourStar} 한쪽으로 쏠려 있음. 분산이 필요`,
    () => `후반 체력 저하가 실점으로 이어지는 패턴 반복. 교체 타이밍 앞당겨야`,
    (t) => `${t.rivalStar}(${t.rivalStarStat}) 같은 해결사가 경쟁팀엔 있다는 게 차이`,
    (t) => `현재 ${t.gapTag} 구도. 이제부턴 약팀 상대로 승점 안 흘리는 꾸준함 싸움`,
    () => `세트피스 수비 집중력 떨어진 장면이 계속 나온다`,
    () => `중원 압박 강도 떨어지니까 상대 빌드업이 너무 편했다`,
    () => `멘탈 관리가 관건. 우승 경쟁 압박감에 선수들 몸이 굳었다`,
  ],
  meme: [
    () => `오늘 치킨 반 남김… 입맛 없다 ㅠ`,
    () => `순위표 새로고침 100번 했는데 안 바뀜 ㅋㅋ ㅠㅠ`,
    () => `설레발 친 사람 누구냐 자수해라`,
    () => `괜찮아… 아직… 괜찮아… (안 괜찮음)`,
    (t) => `${t.rival} 팬 친구한테 카톡 폭탄 맞는 중 ㅠㅠ`,
    () => `오늘 밤 커뮤 평화롭기는 글렀다 ㅋㅋ`,
    () => `우승 경쟁 보다가 흰머리 세 가닥 생김`,
    () => `이번 주는 축구 기사 안 볼 거다 (5분 뒤 봄)`,
    () => `심장이 남아나질 않는다 이 팀 응원하면`,
    () => `스트레스로 탈모 오면 구단이 책임져라 ㅋㅋ`,
  ],
};

const TITLE_CROWN_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `우리가 챔피언이다!!!`,
    () => `이 순간을 위해 한 시즌을 버텼다 ㅠㅠ`,
    (t) => `${t.ourStar} 고맙다 진짜 평생 기억한다`,
    () => `우승 퍼레이드 어디서 하냐 당장 간다`,
    (t) => `승점 ${t.points}점 리그 챔피언. 숫자 하나하나가 감동이다`,
    () => `눈물 나서 화면이 안 보인다`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데… 축하한다. 올 시즌은 너네가 더 강했다`,
    () => `내년엔 우리가 뺏어온다 기다려라`,
    (t) => `인정하기 싫은데 ${t.club} 우승 자격 있다`,
    () => `우리 보드진은 이걸 보고도 가만히 있냐`,
    () => `우승 축하는 해줌. 근데 너무 시끄럽게 굴지는 마라 ㅋ`,
    () => `이 격차를 못 좁힌 우리 팀이 문제다…`,
  ],
  analyst: [
    () => `상위권 맞대결 승점 관리가 결국 우승을 만들었다`,
    (t) => `${t.ourStar}(${t.ourStarStat}) 중심 공격 설계가 시즌 최고의 무기였음`,
    (t) => `승점 ${t.points}점, 꾸준함으로 따낸 정직한 우승`,
    () => `위기 때마다 무너지지 않은 멘탈이 진짜 우승 원동력`,
    () => `전술 변주와 로테이션 운영이 긴 시즌을 버티게 했다`,
    () => `이제 관심은 하나. 이 전력 그대로 왕조를 세울 수 있느냐`,
  ],
  meme: [
    () => `오늘 동네 치킨집 매출 우리가 다 올림 ㅋㅋ`,
    () => `우승 짤 저장하느라 폰 용량 꽉 참`,
    () => `트로피 닦이 드디어 출동 ㅋㅋㅋ`,
    (t) => `${t.rival} 팬 친구 오늘 연락 두절 ㅋㅋ`,
    () => `내일 출근 못 함 사유: 리그 우승`,
    () => `오늘 밤은 무한 하이라이트 재생이다`,
  ],
};

const TITLE_HEARTBREAK_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `한 시즌 내내 고생했다… 너무 아프다`,
    () => `준우승도 대단한 거다. 고개 들어라`,
    () => `이 아픔 잊지 말고 다음 시즌 꼭 되찾자`,
    (t) => `${t.ourStar} 고개 숙인 거 보고 같이 울었다`,
    () => `마지막 한 경기가 너무 잔인했다`,
    () => `그래도 끝까지 응원한 거 후회 안 한다`,
  ],
  rival: [
    (t) => `${t.rival} 팬입니다. 마지막에 웃는 팀이 진짜다 ㅋㅋ`,
    () => `우승 트로피는 끝까지 버틴 팀 거다 ㅎㅎ`,
    (t) => `${t.club} 팬들 위로는 해줄게… 근데 우승은 우리 거 ㅋ`,
    () => `최종전 대역전 맛 진짜 끝내준다 ㅋㅋㅋ`,
    () => `막판에 1위 내주는 기분 어떠냐 ㅋ`,
    () => `다음 시즌에도 마지막에 웃는 건 우리일 거다`,
  ],
  analyst: [
    () => `최종전 압박감 관리가 승패를 갈랐다`,
    () => `막판 승점 관리 실패가 그대로 순위에 반영됐다`,
    () => `승점 1점, 득실차 한 골이 이렇게 무섭다`,
    () => `스쿼드 뎁스 부족이 시즌 막판 체력전에서 드러났다`,
    () => `준우승도 나쁜 시즌은 아니다. 보강 포인트가 명확해졌을 뿐`,
    () => `우승 레이스는 마지막 5경기 폼이 결정한다는 걸 다시 확인`,
  ],
  meme: [
    () => `오늘은 아무 말도 하지 마라… 그냥 자러 간다`,
    () => `시즌 마지막 날 이게 무슨 일이냐 ㅠㅠ`,
    () => `순위표 보기 싫어서 폰 껐다`,
    () => `치킨 시켰는데 그냥 식는 중`,
    () => `기억 삭제 기능 출시 시급`,
    () => `괜찮아… 2위도… 아니 안 괜찮아 ㅠㅠ`,
  ],
};

export const TITLE_COMMENT_POOLS: Record<
  TitleToneGroup,
  Record<StoryCommentVoice, readonly StoryCommentTemplate<TitleRaceContext>[]>
> = {
  preview: buildVoicePools('trc-c-prev', TITLE_PREVIEW_LINES),
  up: buildVoicePools('trc-c-up', TITLE_UP_LINES),
  down: buildVoicePools('trc-c-down', TITLE_DOWN_LINES),
  crown: buildVoicePools('trc-c-crown', TITLE_CROWN_LINES),
  heartbreak: buildVoicePools('trc-c-hb', TITLE_HEARTBREAK_LINES),
};

/** Lines that call the club's form a slump: used only with 2+ losses in the last five. */
export const TITLE_SLUMP_ONLY_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'trc-a-chs-2',
  'trc-c-down-rival-7',
  'trc-c-down-analyst-1',
  'trc-p-slip-2',
]);

/** Lines that praise the club's form: used only with 3+ wins and at most one loss in the last five. */
export const TITLE_HOT_FORM_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'trc-c-prev-diehard-3',
  'trc-c-up-analyst-12',
  'trc-p-lead-3',
]);

export const TITLE_KIND_TONE: Record<TitleStoryKind, TitleToneGroup> = {
  six_preview: 'preview',
  six_win: 'up',
  six_draw: 'up',
  six_loss: 'down',
  retake_first: 'up',
  stretch_away: 'up',
  chaser_closing: 'down',
  magic_number: 'up',
  title_clinched: 'crown',
  final_day_title: 'crown',
  final_day_heartbreak: 'heartbreak',
};

// ═══════════════════════════════════════════════════════════════════════════
// 6) TITLE RACE COMMUNITY BOARD POSTS
// ═══════════════════════════════════════════════════════════════════════════

export type TitlePostFamily = 'six_up' | 'six_down' | 'lead' | 'crown' | 'slip' | 'heartbreak';

export const TITLE_POST_TEMPLATES: Record<TitlePostFamily, readonly StoryPostTemplate<TitleRaceContext>[]> = {
  six_up: [
    {
      id: 'trc-p-sixup-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.rival}전 ${t.score} 승리!! 순위표 보러 가자 ㅋㅋㅋ`,
      body: (t) => `${t.hero} 오늘 미쳤다. 승점 6점짜리 경기 잡고 현재 ${t.rank}위(승점 ${t.points}). ${t.rival} 팬들 표정 궁금하네 ㅋㅋ`,
      comments: (t) => [
        { text: `오늘 같은 날 때문에 축구 본다 ㅠㅠ` },
        { text: `${t.rival} 커뮤 지금 난리 났더라 ㅋㅋ` },
        { text: `ㄴ 구경은 가되 매너는 지키자 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-2',
      boardTag: '개념글',
      title: (t) => `[분석] ${t.rival}전 승리 포인트 — 우승 경쟁에서 이런 경기 잡는 법`,
      body: (t) =>
        `중원 숫자 싸움에서 밀리지 않은 게 제일 컸고 ${t.hero} 쪽 전환이 계속 살아 있었다. 최근 폼 ${t.form}, 상대는 ${t.rivalForm}. 흐름 탄 팀이 무섭다`,
      comments: () => [
        { text: `분석 개추. 중원 싸움 ㄹㅇ 압도했음` },
        { text: `다음 빅매치도 이 운영이면 된다` },
        { text: `ㄴ 노출도 관리만 좀 하자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-3',
      boardTag: '갈드컵',
      title: (t) => `${t.rival} 잡은 지금 ${t.club} 우승 확률 몇 %라고 봄?`,
      body: (t) => `남은 ${t.remaining}경기, 현재 ${t.rank}위에 승점 ${t.points}점. 난 60%는 넘는다고 본다. 반박 환영`,
      comments: (t) => [
        { text: `70%. 오늘 경기력이면 충분함` },
        { text: `${t.rival} 팬인데 아직 50:50이다 ㅋ` },
        { text: `ㄴ 정신승리 잘 보고 갑니다 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-4',
      boardTag: '경기후기',
      title: (t) => `${t.rival}전 ${t.score} 후기: 심장 아직도 뛴다`,
      body: (t) => `경기 내내 손에 땀 쥐고 봤다. ${t.hero}(평점 ${t.heroRating}) 오늘 진짜 클래스 보여줌. 이런 경기 잡아야 우승한다`,
      comments: () => [
        { text: `나도 아직 심장 뜀 ㅋㅋㅋ` },
        { text: `오늘 경기 시즌 베스트 후보다` },
        { text: `ㄴ ㅇㅈ 하이라이트 저장 완료`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-5',
      boardTag: '속보',
      title: (t) => `[속보] ${t.club}, 우승 경쟁자 ${t.rival} 격파… 상대 팬덤 반응.txt`,
      body: (t) => `"감독 전술 왜 저래" "${t.rivalStar} 혼자 축구함" "이적시장 때 뭐 했냐" ㅋㅋ ${t.score} 결과에 상대 커뮤 폭발 중`,
      comments: () => [
        { text: `남의 집 불구경 꿀잼 ㅋㅋㅋ` },
        { text: `너무 놀리면 업보 온다 적당히 하자` },
        { text: `ㄴ ㄹㅇ 다음 맞대결 때 돌려받음 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-6',
      boardTag: '실시간',
      title: (t) => `${t.round}R ${t.rival}전 승리 = 올 시즌 최고 경기 인정?`,
      body: (t) => `결과도 결과인데 ${withRo(t.score)} 이긴 과정이 완벽했음. 우승 경쟁팀 상대로 이렇게 하는 거 처음 본다`,
      comments: () => [
        { text: `인정. 시즌 베스트 경기 확정` },
        { text: `아직 시즌 남았다 더 좋은 경기 나올 거다` },
        { text: `ㄴ 그 경기가 우승 확정 경기였으면 ㅋㅋ`, isReply: true },
      ],
    },
  ],
  six_down: [
    {
      id: 'trc-p-sixdn-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.rival}한테 ${t.score}… 우승 경쟁 이제 어떻게 되냐`,
      body: (t) => `승점 6점짜리 경기 내줬다. 현재 ${t.rank}위(승점 ${t.points}). ${t.gapLine} 멘탈 잡자 다들`,
      comments: () => [
        { text: `아직 끝난 거 아니다 고개 들자` },
        { text: `오늘은 진짜 아프다… 잠 안 올 듯` },
        { text: `ㄴ 다음 경기 이기면 다시 분위기 산다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-2',
      boardTag: '갈드컵',
      title: (t) => `${t.rival}전 패배 감독 탓 vs 선수 탓 (${t.score})`,
      body: () => `교체 타이밍 늦었던 건 감독, 결정적 찬스 날린 건 선수. 너네는 몇 대 몇이라고 봄?`,
      comments: () => [
        { text: `감독 6 선수 4. 플랜 B가 안 보였음` },
        { text: `오늘은 상대가 더 잘했다 깔끔하게 인정하자` },
        { text: `ㄴ ㅇㅈ 억지로 탓할 필요 없음`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-3',
      boardTag: '개념글',
      title: (t) => `[분석] ${t.rival}전 패배 원인: 우리가 놓친 3가지`,
      body: (t) =>
        `1. ${t.rivalStar} 견제가 느슨했다 2. 선제 실점 후 무리한 라인 올리기 3. 교체 타이밍. 최근 폼 ${t.form}, 다음 경기부턴 고쳐야 한다`,
      comments: () => [
        { text: `1번 ㄹㅇ 거기서 계속 뚫림` },
        { text: `정리 개추. 감독도 이거 봤으면` },
        { text: `ㄴ 노출도 높을 때 패턴 변주도 필요함`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-4',
      boardTag: '경기후기',
      title: (t) => `${t.rival}전 보고 멘탈 나감… ${t.score}`,
      body: (t) => `${t.hero} 혼자 분전하는데 너무 안타까웠다. 그래도 남은 ${t.remaining}경기 다 이기면 된다`,
      comments: () => [
        { text: `나도 멘탈 탈탈 털림 ㅠ` },
        { text: `우승 경쟁은 원래 이렇게 피 말린다` },
        { text: `ㄴ 끝까지 응원하자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-5',
      boardTag: '속보',
      title: (t) => `[속보] ${t.rival} 팬덤, ${t.club} 꺾고 축제 분위기… 순위표 요동`,
      body: (t) => `${t.score} 결과 이후 상대 커뮤는 "우승 각"이라며 들떠 있음. 현재 ${t.club} ${t.rank}위, ${t.rival} ${t.rivalRank}위`,
      comments: () => [
        { text: `벌써 우승 각이래 ㅋㅋ 설레발은 저쪽이 더 심하네` },
        { text: `우리가 더 꾸준하면 결국 순위 돌아온다` },
        { text: `ㄴ 마지막에 웃는 팀이 진짜다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-6',
      boardTag: '실시간',
      title: (t) => `${t.rival}한테 졌다고 우승 포기하는 사람들 나와라`,
      body: (t) => `아직 ${t.remaining}경기 남았다. 승점 ${t.points}점이면 충분히 싸울 수 있다. 냄비 근성 그만`,
      comments: () => [
        { text: `맞말. 시즌은 길다` },
        { text: `근데 오늘 경기력은 욕먹을 만했음` },
        { text: `ㄴ 욕은 하되 포기는 하지 말자`, isReply: true },
      ],
    },
  ],
  lead: [
    {
      id: 'trc-p-lead-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.round}R 순위표 맨 위 ${t.club} ㅋㅋㅋ 캡처 박제한다`,
      body: (t) => `승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}. 이 자리 끝까지 지키자`,
      comments: () => [
        { text: `캡처 완료 ㅋㅋ 배경화면 간다` },
        { text: `설레발 금지! 아직 시즌 남았다` },
        { text: `ㄴ 캡처는 설레발 아님 기록임 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-2',
      boardTag: '개념글',
      title: (t) => `[정리] ${t.club} 우승 시나리오 계산해 봄 (남은 ${t.remaining}경기)`,
      body: (t) =>
        `현재 승점 ${t.points}점, 2위 ${t.chaser} ${t.rivalPoints}점. 남은 경기에서 승점 관리만 잘하면 자력 우승 가능. 핵심은 ${t.ourStar} 체력 관리`,
      comments: () => [
        { text: `정리 개추. 자력 우승이 제일 깔끔함` },
        { text: `부상만 안 터지면 된다 제발` },
        { text: `ㄴ 로테이션 적당히 돌리자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-3',
      boardTag: '갈드컵',
      title: (t) => `솔직히 지금 ${t.club} 잡을 팀 있냐? (${t.round}R 선두)`,
      body: (t) => `최근 5경기 ${t.form}. 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}. 이 정도면 우승 후보 1순위 반박 불가 아님?`,
      comments: (t) => [
        { text: `${t.chaser} 팬인데 아직 모른다 ㅋ` },
        { text: `ㄴ 순위표 보고 와라 ㅋㅋ`, isReply: true },
        { text: `설레발은 접고 다음 경기 집중하자` },
      ],
    },
    {
      id: 'trc-p-lead-4',
      boardTag: '속보',
      title: (t) => `[속보] ${t.chaser} 팬덤 비상… 선두 ${josa(t.club, '과/와')} ${t.leadTag}`,
      body: (t) => `${t.round}R 결과로 우승 레이스 구도가 굳어지는 분위기. ${t.chaser} 커뮤는 "아직 끝나지 않았다"며 버티는 중`,
      comments: () => [
        { text: `버텨라 ㅋㅋ 우리는 계속 간다` },
        { text: `상대 커뮤 구경 갔다 왔는데 분위기 싸하더라` },
        { text: `ㄴ 너무 자극하지 말자 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-5',
      boardTag: '경기후기',
      title: (t) => `선두 ${t.club}, 이번 라운드 보고 우승 예감 온 사람?`,
      body: (t) => `${t.hero} 경기력 보고 확신 들었다. 승점 ${t.points}점, 이대로 가면 된다`,
      comments: () => [
        { text: `나도 예감 왔다 ㅋㅋ` },
        { text: `예감은 예감일 뿐 끝까지 집중` },
        { text: `ㄴ 그래도 기분은 좋잖아 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-6',
      boardTag: '실시간',
      title: (t) => `설레발 아니고 ${t.club} 우승 확률 진지하게 토론해 보자`,
      body: (t) => `선두에 ${t.leadTag}, 남은 ${t.remaining}경기. 변수는 부상과 전술 노출도. 너네 생각은?`,
      comments: () => [
        { text: `부상만 피하면 80% 이상` },
        { text: `노출도 관리가 진짜 변수임` },
        { text: `ㄴ 포메이션 한 번씩 비틀어 주면 됨`, isReply: true },
      ],
    },
  ],
  crown: [
    {
      id: 'trc-p-crown-1',
      boardTag: '속보',
      hotWeight: 2,
      title: (t) => `🏆 ${t.club} 리그 우승!!!!! 다들 모여라`,
      body: (t) => `승점 ${t.points}점, ${t.clinchTag} 우승 확정. 이 순간을 위해 한 시즌을 버텼다 ㅠㅠ`,
      comments: () => [
        { text: `우리가 챔피언이다!!!` },
        { text: `울면서 글 쓰는 중 ㅠㅠ` },
        { text: `ㄴ 나도 ㅠㅠ 오늘은 다 같이 울자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-crown-2',
      boardTag: '개념글',
      title: (t) => `[정리] ${t.club} 우승 시즌을 만든 숫자들`,
      body: (t) => `승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차. 그 중심엔 ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '이/가')} 있었다`,
      comments: (t) => [
        { text: `정리 개추. ${t.ourStar} 올해의 선수다` },
        { text: `숫자로 봐도 완벽한 시즌` },
        { text: `ㄴ 다음은 왕조 간다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-crown-3',
      boardTag: '실시간',
      title: () => `우승 확정 순간 다들 뭐 하고 있었냐 ㅋㅋ`,
      body: () => `나는 거실에서 소리 지르다 이웃한테 벽 두드림 당함 ㅋㅋㅋ 근데 하나도 안 미안함`,
      comments: () => [
        { text: `회사 화장실에서 몰래 봤다 ㅋㅋ` },
        { text: `가족들 다 깨움 ㅋㅋㅋ` },
        { text: `ㄴ 오늘은 다 용서된다 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-crown-4',
      boardTag: '갈드컵',
      title: (t) => `${t.club} 이번 우승, 왕조의 시작이냐 반짝이냐`,
      body: (t) => `${t.ourStar} 중심의 스쿼드가 유지되면 왕조 각이라고 본다. 반박 환영`,
      comments: (t) => [
        { text: `왕조 시작이다 반박 시 ${t.ourStar} 팬 아님` },
        { text: `다음 시즌 이적시장이 관건` },
        { text: `ㄴ 재계약부터 챙기자`, isReply: true },
      ],
    },
  ],
  slip: [
    {
      id: 'trc-p-slip-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.round}R 순위표 보고 식은땀 난 사람`,
      body: (t) => `선두는 지켰는데 ${josa(t.chaser, '과/와')} ${t.leadTag}. 숨소리가 바로 뒤에서 들린다`,
      comments: () => [
        { text: `나 ㅠㅠ 심장 떨린다` },
        { text: `아직 1위다 쫄지 말자` },
        { text: `ㄴ 다음 경기만 이기면 된다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-2',
      boardTag: '갈드컵',
      title: (t) => `이 페이스면 ${t.chaser}한테 역전당하는 거 아니냐`,
      body: (t) => `최근 5경기 ${t.form}. 폼이 떨어지는 게 눈에 보인다. 감독이 뭔가 바꿔야 할 타이밍`,
      comments: () => [
        { text: `너무 비관적이다 아직 선두다` },
        { text: `폼 하락은 맞음. 로테이션 필요` },
        { text: `ㄴ 노출도 확인해 봐라 그게 원인일 수도`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-3',
      boardTag: '개념글',
      title: (t) => `[정리] 선두 ${t.club}, 추격 허용한 원인과 해법`,
      body: (t) => `승점 ${t.points}점 vs ${t.chaser} ${t.rivalPoints}점. 원인은 체력 저하와 패턴 노출, 해법은 로테이션과 포메이션 변주`,
      comments: () => [
        { text: `정리 깔끔. 감독님 이거 보세요` },
        { text: `체력 관리가 제일 시급함` },
        { text: `ㄴ 벤치 자원 활용 좀 하자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-4',
      boardTag: '속보',
      title: (t) => `[속보] ${t.chaser} 커뮤 "이제 우리 차례" 분위기… 격차 ${t.leadTag}`,
      body: (t) => `${t.round}R 결과로 ${t.chaser} 팬덤이 들썩이고 있음. 아직 선두는 ${t.club}`,
      comments: () => [
        { text: `김칫국 오지게 마시네 ㅋㅋ` },
        { text: `근데 진짜 긴장해야 되는 건 맞음` },
        { text: `ㄴ 결과로 입 닫게 하자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-5',
      boardTag: '실시간',
      title: () => `선두 팀 팬인데 왜 이렇게 불안하냐 ㅋㅋ ㅠ`,
      body: (t) => `1위인데 마음이 편하지가 않다. ${josa(t.chaser, '과/와')} ${t.leadTag}, 남은 ${t.remaining}경기 버틸 수 있겠지?`,
      comments: () => [
        { text: `버틸 수 있다. 믿자` },
        { text: `우승 경쟁은 원래 불안한 거다 ㅋㅋ` },
        { text: `ㄴ 그게 이 맛에 보는 거지`, isReply: true },
      ],
    },
  ],
  heartbreak: [
    {
      id: 'trc-p-hb-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: () => `최종전 보고 아직도 손이 떨린다… 준우승이라니`,
      body: (t) => `마지막 날 ${t.rival}에 1위를 내줬다. 한 시즌 고생한 선수들 생각하면 너무 아프다`,
      comments: () => [
        { text: `오늘은 아무 말도 하지 말자… ㅠㅠ` },
        { text: `준우승도 잘한 거다. 고개 들자` },
        { text: `ㄴ 다음 시즌 꼭 되찾자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-hb-2',
      boardTag: '개념글',
      title: (t) => `[정리] ${t.club} 준우승 시즌, 무엇이 모자랐나`,
      body: (t) => `최종 승점 ${t.points}점, 막판 5경기 ${t.form}. 결국 승점 한두 점 싸움이었다. 스쿼드 뎁스 보강이 다음 시즌 과제`,
      comments: () => [
        { text: `정리 개추. 뎁스 문제 ㄹㅇ` },
        { text: `막판 체력전에서 밀린 게 제일 아프다` },
        { text: `ㄴ 오프시즌 영입이 중요해졌다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-hb-3',
      boardTag: '갈드컵',
      title: (t) => `${t.rival} 역전 우승, 실력이냐 운이냐`,
      body: () => `솔직히 막판 흐름은 저쪽이 좋았다. 인정할 건 인정하자. 근데 너무 아프다`,
      comments: (t) => [
        { text: `${t.rival} 팬인데 실력이다 ㅋ` },
        { text: `ㄴ 오늘은 그냥 지나가라 제발 ㅠ`, isReply: true },
        { text: `다음 시즌에 갚으면 된다` },
      ],
    },
  ],
};

export const TITLE_KIND_POST_FAMILY: Partial<Record<TitleStoryKind, TitlePostFamily>> = {
  six_win: 'six_up',
  six_loss: 'six_down',
  retake_first: 'lead',
  stretch_away: 'lead',
  magic_number: 'lead',
  chaser_closing: 'slip',
  title_clinched: 'crown',
  final_day_title: 'crown',
  final_day_heartbreak: 'heartbreak',
};

/** Prefixes for template ids that must survive the full 3-season dynasty in `usedNewsTemplateIds`. */
export const LONG_LIVED_TEMPLATE_ID_PREFIXES: readonly string[] = [
  CUP_TEMPLATE_ID_PREFIX,
  TITLE_RACE_TEMPLATE_ID_PREFIX,
  'cov:',
];
