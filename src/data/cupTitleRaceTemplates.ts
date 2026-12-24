import type { CommunityBoardTag } from '../types/dynasty';
import { josa } from './newsTemplates';

/**
 * Picks 로/으로 after a number or score read aloud in Korean ("2-0으로", "3-1로", "승점 76으로").
 * 1·7·8 end in ㄹ and 2·4·5·9 end in a vowel (→ 로); 0·3·6 end in another consonant (→ 으로).
 * Only for a value that ends in its number, with or without a bracket. "3점 차" goes through `josa`.
 */
export function withRo(value: string | number): string {
  const text = String(value).trim();
  const lastDigit = text.match(/(\d)\)?$/)?.[1];
  const useEuro = lastDigit !== undefined && ['0', '3', '6'].includes(lastDigit);
  return `${text}${useEuro ? '으로' : '로'}`;
}

/** The same score told from the other side: "0 - 2 (PK 3-4)" is "2 - 0 (PK 4-3)" for them */
function flipped(score: string): string {
  return score.replace(/(\d+)( ?- ?)(\d+)/g, '$3$2$1');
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
  /** Our goals first (incl. extra time), or the winner's goals first in stories about other clubs */
  score: string;
  /** Penalty shootout score (`5-4`) or empty string */
  pens: string;
  /** Optional leading-space sentence explaining ET / shootout, or empty string */
  decider: string;
  hero: string;
  heroRating: string;
  /** v12.91.0: the best of our players was also the official MOM (the opponent may have taken it) */
  heroIsMom?: boolean;
  ourStar: string;
  oppStar: string;
  /** Full sentence framing the double / treble picture from real standings */
  ambition: string;
  /** Short headline tag for a cup win: `더블 달성` / `이제 리그까지 노린다` */
  trophyTag: string;
  rotated: number;
  rotatedNames: string;
  winner: string;
  loser: string;
  winnerRank: number;
  loserRank: number;
  /** v13.1.0 facts of an ordinary win. Missing: the match data does not hold it, so nothing is said about it */
  venue?: 'home' | 'away';
  /** "김철수(12분·55분), 이영희(70분)" — our own scorers in the order of their first goal */
  scorers?: string;
  /** Minutes of the goals the opponents put into their own net: "34분" */
  ownGoals?: string;
  /** Our goal that broke the level score for good; `level` = goals of each side before it */
  ahead?: { name: string; minute: number; level: number };
  /** The next tie: the bracket has it from the moment this stage is over */
  next?: {
    stage: string;
    opp: string;
    oppRank: number;
    isHome: boolean;
    /** played after this league round */
    round: number;
    /** whom they beat to get there */
    beat?: { name: string; score: string; pens: string };
  };
  /** The club we beat in the stage before */
  beaten?: string;
  /** Of the clubs still in the cup the one highest in the league */
  bestLeft?: { name: string; rank: number };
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
  /** League matches left after this round — 0 on the final day, so never print "남은 0경기" */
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
  /** no summer window and no contracts to renew after this season */
  isLastSeason?: boolean;
  /** Points between the top of the table and us / the rival. Missing: not known, so nothing is claimed about it */
  topGap?: number;
  rivalTopGap?: number;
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

/** "MOM은 ○○(평점 8.1)." — or only our own best when the opponent took the award */
function bestLine(c: CupStoryContext): string {
  return c.heroIsMom ? `MOM은 ${c.hero}(평점 ${c.heroRating}).` : `팀 최고 평점은 ${c.hero}(${c.heroRating}).`;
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

/** Picks the wording for a race that still has matches left, or for the final day. */
function ifLeft(t: TitleRaceContext, left: string, done: string): string {
  return t.remaining > 0 ? left : done;
}

/** Points a club may be off the top and still be called a rival for the title in plain words */
const TITLE_REACH = 6;

/** Both clubs are close enough to the top that beating the other one is half a title */
function bothInReach(t: TitleRaceContext): boolean {
  return (t.topGap ?? Infinity) <= TITLE_REACH && (t.rivalTopGap ?? Infinity) <= TITLE_REACH;
}

/** "2 - 2" of "2 - 2 (PK 4-3)": the shoot-out gets a sentence of its own */
function playScore(c: CupStoryContext): string {
  return c.score.replace(/\s*\(PK [^)]*\)$/, '');
}

/** The sentences that have something to say, one space between them */
function told(...sentences: ReadonlyArray<string | false | undefined>): string {
  return sentences.filter(Boolean).join(' ');
}

/** Who scored for us, in the words of the article; an own goal has no scorer of ours */
function goalsTold(c: CupStoryContext, words: (scorers: string) => string): string {
  return told(
    c.scorers && words(c.scorers),
    c.ownGoals && (c.scorers ? `${c.ownGoals}에는 상대 자책골도 나왔습니다.` : `${c.club}의 골은 ${c.ownGoals}에 나온 상대 자책골입니다.`),
  );
}

/** Goals of an ordinary win: [ours, theirs] */
function goalsOfScore(c: CupStoryContext): [number, number] {
  const [us, them] = playScore(c).split('-').map((n) => Number(n));
  return [us, them];
}

/** Closing sentence of a title-race article. */
function restLine(t: TitleRaceContext): string {
  return ifLeft(t, `남은 경기는 ${t.remaining}경기입니다.`, '올 시즌 리그 경기는 이제 없습니다.');
}

// ═══════════════════════════════════════════════════════════════════════════
// 1) DOMESTIC CUP ARTICLES
// ═══════════════════════════════════════════════════════════════════════════

export type CupStoryKind =
  | 'giant_kill_win'
  | 'giant_kill_victim'
  | 'other_upset'
  | 'sf_preview'
  | 'strong_win'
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
  | 'other_champion'
  | 'plain_win';

export const CUP_ARTICLE_TEMPLATES: Record<CupStoryKind, readonly StoryArticleTemplate<CupStoryContext>[]> = {
  giant_kill_win: articles<CupStoryContext>('cup-a-gkw', [
    [
      (c) => `리그 ${c.oppRank}위 ${c.opp} 잡았다… ${c.club}, ${c.cup} ${c.stage}에서 ${c.score}`,
      (c) => `순위표에서 ${c.rankGap}계단 위에 있던 팀이 짐을 쌌습니다. ${josa(c.hero, '이/가')} 평점 ${withRo(c.heroRating)} 팀에서 가장 빛났고, 리그 ${c.userRank}위 ${josa(c.club, '은/는')} ${c.nextStep}에 성공했습니다.`,
    ],
    [
      (c) => `"우리가 졌다고 쓴 기사 다 지워주세요" ${c.club}, ${c.cup}에서 ${c.opp} 격파`,
      (c) => `경기 전 예상은 ${c.opp} 쪽이었습니다. ${josa(c.club, '은/는')} 리그 ${c.oppRank}위를 ${withRo(c.score)} 돌려세우고 ${c.nextStep}에 성공했습니다.`,
    ],
    [
      (c) => `${c.cup} ${c.stage} 최대 이변은 ${c.club}, ${c.opp}에 ${c.score}`,
      (c) => `휘슬이 울리자 ${c.club} 벤치가 전부 그라운드로 뛰어나왔습니다. 끝까지 버틴 쪽이 이겼고, 그 중심에 ${josa(c.hero, '이/가')} 있었습니다.`,
    ],
    [
      (c) => `${c.userRank}위가 ${c.oppRank}위를 이겼다, ${c.club} ${c.nextStep}`,
      (c) => `${c.cup} ${c.stage}에서 ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} ${withRo(c.score)} 꺾었습니다. 리그 순위 ${c.rankGap}계단 차이가 이날은 소용없었습니다.`,
    ],
    [
      (c) => `${c.opp} 팬들 침묵… ${c.club}, ${c.cup} ${c.stage}에서 대어를 낚았다`,
      (c) => `${josa(c.oppStar, '이/가')} 버틴 ${c.opp}의 공세를 견뎌낸 ${josa(c.club, '이/가')} ${withRo(c.score)} 이겼습니다. 돌아가는 길, 팬들의 노래가 길어졌습니다.`,
    ],
  ]),
  giant_kill_victim: articles<CupStoryContext>('cup-a-gkv', [
    [
      (c) => `${c.club}, 리그 ${c.oppRank}위 ${c.opp}에 ${c.score} 덜미… ${c.cup} ${c.stage} 탈락`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} 한참 아래 있는 ${c.opp}에 무릎을 꿇었습니다. ${c.cup} 도전은 ${c.stage}에서 끝났습니다.`,
    ],
    [
      (c) => `이번 이변의 희생양은 ${c.club}… ${c.opp}에 ${c.score}`,
      (c) => `순위표 ${c.rankGap}계단 차이가 90분 안에 지워졌습니다. ${josa(c.opp, '은/는')} 물러서지 않았고, ${josa(c.club, '은/는')} ${c.cup}에서 일찍 짐을 쌌습니다.`,
    ],
    [
      (c) => `${c.oppRank}위 ${c.opp}에 발목 잡혔다, ${c.club} ${c.cup} ${c.stage}에서 끝`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} ${withRo(c.score)} 졌습니다. 팬 게시판은 밤새 시끄러웠습니다.`,
    ],
    [
      (c) => `${c.opp}의 밤, ${c.club}의 침묵… ${c.cup} ${c.stage}`,
      (c) => `${c.oppRank}위 ${josa(c.opp, '이/가')} ${c.userRank}위 ${josa(c.club, '을/를')} ${withRo(flipped(c.score))} 꺾었습니다. ${josa(c.club, '은/는')} 노릴 수 있던 트로피 하나를 놓쳤습니다.`,
    ],
  ]),
  other_upset: articles<CupStoryContext>('cup-a-ups', [
    [
      (c) => `리그 ${c.winnerRank}위 ${c.winner}, ${c.loserRank}위 ${c.loser} 잡았다… ${c.cup} ${c.stage} 이변`,
      (c) => c.pens
        ? `${josa(c.winner, '이/가')} ${josa(c.loser, '을/를')} 승부차기로 꺾고 다음 라운드에 올랐습니다. 120분은 ${playScore(c)}, 승부차기는 ${withRo(c.pens)} 끝났습니다. 두 팀의 리그 순위는 ${c.rankGap}계단 차이였습니다.`
        : `${josa(c.winner, '이/가')} ${withRo(c.score)} ${josa(c.loser, '을/를')} 꺾고 다음 라운드에 올랐습니다.${c.decider} 두 팀의 리그 순위는 ${c.rankGap}계단 차이였습니다.`,
    ],
    [
      (c) => `${c.loser} 떨어졌다, ${c.winner}에 ${flipped(c.score)} 패배`,
      (c) => `리그 ${c.loserRank}위 ${josa(c.loser, '이/가')} 떨어지면서 ${c.cup} 대진이 활짝 열렸습니다.${c.decider} 리그 ${c.winnerRank}위 ${josa(c.winner, '은/는')} 다음 상대를 기다립니다.`,
    ],
    [
      (c) => `"이래서 컵대회 본다" ${c.winner}, ${c.cup}에서 ${c.loser} 격파`,
      (c) => c.pens
        ? `리그 ${c.loserRank}위 ${josa(c.loser, '과/와')} 120분 동안 ${playScore(c)}. ${josa(c.winner, '이/가')} 승부차기 ${withRo(c.pens)} 이겼습니다. 대진표에 남은 팀들도 마음을 놓을 수 없게 됐습니다.`
        : `리그 ${c.loserRank}위 ${josa(c.loser, '을/를')} 상대로 ${josa(c.winner, '이/가')} ${c.score} 승리를 따냈습니다.${c.decider} 대진표에 남은 팀들도 마음을 놓을 수 없게 됐습니다.`,
    ],
    [
      (c) => `${c.loser} 팬들 말없이 경기장 떠났다… ${c.cup} ${c.stage} 탈락`,
      (c) => c.pens
        ? `${josa(c.loser, '이/가')} 리그 ${c.winnerRank}위 ${josa(c.winner, '과/와')} ${withRo(flipped(playScore(c)))} 비긴 뒤 승부차기에서 ${withRo(flipped(c.pens))} 져 탈락했습니다.`
        : `${josa(c.loser, '이/가')} 리그 ${c.winnerRank}위 ${c.winner}에 ${withRo(flipped(c.score))} 져 탈락했습니다.${c.decider}`,
    ],
  ]),
  sf_preview: articles<CupStoryContext>('cup-a-sfp', [
    [
      (c) => `[${c.cup} 4강 프리뷰] ${c.club} vs ${c.opp}, 이기면 결승`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '과/와')} ${c.oppRank}위 ${josa(c.opp, '이/가')} 단판으로 맞붙습니다. 상대 ${josa(c.oppStar, '을/를')} 묶어야 결승이 보입니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 4강에서 ${josa(c.opp, '과/와')} 격돌`,
      (c) => `${c.club}에는 ${josa(c.ourStar, '이/가')}, ${c.opp}에는 ${josa(c.oppStar, '이/가')} 있습니다. 둘 중 한 명은 결승을 관중석에서 봅니다. ${c.ambition}`,
    ],
    [
      (c) => `4강에서 힘 아낄 팀은 없다, ${c.club} vs ${c.opp} 선발 명단 관심`,
      (c) => `${c.cup} 4강은 리그 일정 사이에 끼어 있습니다. 누구를 쉬게 하고 누구를 내보낼지, 선발 명단이 먼저 화제입니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.cup} 4강이 코앞: ${c.oppStar} 막아야 ${c.club}의 결승 길 열린다`,
      (c) => `${josa(c.club, '은/는')} 리그 ${c.oppRank}위 ${josa(c.opp, '과/와')} 결승행 티켓을 다툽니다. 단판이라 먼저 한 골 내주면 따라갈 시간이 짧습니다. ${c.ambition}`,
    ],
  ]),
  strong_win: articles<CupStoryContext>('cup-a-stw', [
    [
      (c) => `${c.club}, 리그 ${c.oppRank}위 ${c.opp} 넘고 ${c.cup} ${c.nextStep}`,
      (c) => `쉽지 않은 대진이었습니다. ${josa(c.club, '이/가')} ${c.stage}에서 ${josa(c.opp, '을/를')} ${withRo(c.score)} 꺾었습니다. ${bestLine(c)}`,
    ],
    [
      (c) => `[${c.cup} ${c.stage}] ${c.opp} 돌려보낸 ${c.club}, ${c.score}`,
      (c) => `리그 ${c.oppRank}위 팀이 ${c.stage}에서 짐을 쌌습니다. ${josa(c.hero, '이/가')} 버틴 ${josa(c.club, '은/는')} ${c.nextStep}에 성공했습니다. ${c.ambition}`,
    ],
    [
      (c) => `"대진운 없다더니" ${c.club}, ${josa(c.opp, '을/를')} 이겼다`,
      (c) => `추첨 때 한숨이 나왔던 경기에서 ${withRo(c.score)} 이겼습니다. ${josa(c.club, '은/는')} ${c.cup} 다음 상대를 한결 편하게 기다립니다.`,
    ],
    [
      (c) => `${c.hero} 평점 ${c.heroRating}, ${c.club} ${c.cup} ${c.nextStep}`,
      (c) => `리그에서 만나도 까다로운 ${josa(c.opp, '을/를')} 상대로 ${c.score} 승리를 거뒀습니다. 경기 뒤 ${josa(c.hero, '은/는')} 팬들 앞에서 한참 손을 흔들었습니다. ${c.ambition}`,
    ],
  ]),
  sf_win: articles<CupStoryContext>('cup-a-sfw', [
    [
      (c) => `[${c.cup} 4강] ${c.club}, ${josa(c.opp, '을/를')} ${withRo(c.score)} 꺾고 결승으로`,
      (c) => `${josa(c.hero, '을/를')} 앞세운 ${josa(c.club, '이/가')} 단판 승부에서 웃었습니다. 트로피까지 한 경기 남았습니다. ${c.ambition}`,
    ],
    [
      (c) => `결승 티켓은 ${c.club}에게… ${c.opp}에 ${c.score}`,
      (c) => `종료 휘슬이 울리자 선수들이 골대 앞 응원석으로 달려갔습니다. ${bestLine(c)} ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 결승 간다`,
      (c) => `리그 ${c.oppRank}위 ${josa(c.opp, '을/를')} 상대로 서두르지 않았습니다. ${josa(c.club, '은/는')} ${withRo(c.score)} 이겨 결승 진출을 확정했습니다.`,
    ],
    [
      (c) => `${c.hero} 날았다! ${c.club}, ${c.opp} 넘어 ${c.cup} 결승 무대로`,
      (c) => `평점 ${c.heroRating}의 ${josa(c.hero, '이/가')} 경기 내내 앞장섰습니다. ${josa(c.club, '은/는')} ${c.score} 승리로 결승 날짜를 달력에 적어 넣었습니다. ${c.ambition}`,
    ],
  ]),
  sf_loss: articles<CupStoryContext>('cup-a-sfl', [
    [
      (c) => `${c.club}, ${c.opp}에 ${c.score} 패배… 결승 문턱에서 멈췄다`,
      (c) => `한 경기만 더 이기면 결승이었습니다. ${josa(c.club, '은/는')} ${c.opp}에 막혀 ${josa(c.cup, '을/를')} 4강에서 마쳤습니다.`,
    ],
    [
      (c) => `[${c.cup} 4강] 결승은 ${c.opp}의 몫, ${c.club} 탈락`,
      (c) => `${c.score}. ${josa(c.hero, '이/가')} 분전했지만 결승 티켓은 상대에게 돌아갔습니다.`,
    ],
    [
      (c) => `${c.opp} 벽 높았다, ${c.club} ${c.cup} 결승행 무산`,
      (c) => `${josa(c.oppStar, '이/가')} 있는 ${josa(c.opp, '이/가')} ${withRo(flipped(c.score))} 이겼습니다. ${josa(c.club, '은/는')} 트로피 하나를 내려놓고 리그로 돌아갑니다.`,
    ],
    [
      (c) => `"트로피 하나가 날아갔다" ${c.club}, ${c.cup} 4강에서 고배`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '이/가')} ${c.oppRank}위 ${c.opp}에 ${withRo(c.score)} 졌습니다. 팬들은 불이 꺼질 때까지 자리를 뜨지 못했습니다.`,
    ],
  ]),
  final_preview: articles<CupStoryContext>('cup-a-fnp', [
    [
      (c) => `[${c.cup} 결승 프리뷰] ${c.club} vs ${c.opp}, 트로피의 주인은?`,
      (c) => `리그 ${c.userRank}위 ${josa(c.club, '과/와')} ${c.oppRank}위 ${josa(c.opp, '이/가')} 단판으로 우승을 가립니다. ${josa(c.oppStar, '을/를')} 막느냐에 트로피가 걸렸습니다. ${c.ambition}`,
    ],
    [
      (c) => `결승이 코앞… ${c.club} 팬들, ${c.cup} 결승 응원 총동원`,
      (c) => `${c.cup} 결승을 앞두고 팬들은 벌써 잠을 설칩니다. 가장 많이 팔린 유니폼은 ${c.ourStar}의 것입니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 결승에서 ${josa(c.opp, '과/와')} 만난다`,
      (c) => `컵대회의 마지막 경기입니다. ${josa(c.club, '이/가')} 트로피를 들려면 ${c.opp}의 ${josa(c.oppStar, '을/를')} 막아야 합니다. ${c.ambition}`,
    ],
    [
      (c) => `${c.cup} 결승 전야: ${c.ourStar} vs ${c.oppStar}`,
      (c) => `두 팀 간판이 결승에서 만납니다. ${josa(c.ourStar, '은/는')} 마지막 훈련이 끝난 뒤에도 한참 훈련장에 남았습니다. ${c.ambition}`,
    ],
    [
      (c) => `리그 ${c.userRank}위 ${c.club}, ${c.oppRank}위 ${c.opp}… ${c.cup} 결승은 순위대로 갈까`,
      (c) => `순위와 상관없이 결승은 한 경기로 끝납니다. ${c.club} 코칭스태프는 연장과 승부차기 키커 순서까지 정해 뒀습니다. ${c.ambition}`,
    ],
  ]),
  final_win: articles<CupStoryContext>('cup-a-fnw', [
    [
      (c) => `[${c.cup} 우승] ${c.club}, ${josa(c.opp, '을/를')} ${withRo(c.score)} 꺾고 정상에 섰다`,
      (c) => `${josa(c.club, '이/가')} ${c.cup} 결승에서 ${josa(c.opp, '을/를')} 꺾고 트로피를 들어 올렸습니다.${c.decider} ${bestLine(c)} ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 챔피언! ${c.trophyTag}`,
      (c) => c.pens
        ? `결승에서 ${josa(c.opp, '과/와')} 120분 동안 ${withRo(playScore(c))} 맞섰고, 승부차기에서 ${withRo(c.pens)} 이겼습니다. ${c.ambition}`
        : `${josa(c.opp, '과/와')} 만난 결승에서 ${withRo(c.score)} 이겼습니다.${c.decider} ${c.ambition}`,
    ],
    [
      (c) => `"${c.hero}의 밤" ${c.club}, ${c.cup} 결승에서 ${c.opp} 제압`,
      (c) => `${c.hero}(평점 ${c.heroRating})${pt(c.hero, '이/가')} 결승에서 팀 최고 평점을 받았습니다.${c.decider} ${c.ambition}`,
    ],
    [
      (c) => `${c.club}, ${c.cup} 들어 올렸다! (${c.score})`,
      (c) => `주장이 트로피를 들자 색종이가 쏟아졌습니다.${c.decider} 라커룸 노랫소리는 자정 가까이까지 이어졌습니다. ${c.ambition}`,
    ],
  ]),
  final_loss: articles<CupStoryContext>('cup-a-fnl', [
    [
      (c) => `[${c.cup} 결승] ${c.club}, ${c.opp}에 ${c.score}… 눈앞에서 놓친 트로피`,
      (c) => `트로피를 눈앞에 두고 마지막 문턱을 넘지 못했습니다.${c.decider} ${josa(c.club, '은/는')} 준우승으로 대회를 마쳤습니다.`,
    ],
    [
      (c) => `은메달 목에 건 ${c.club}, ${c.cup} 우승은 ${c.opp}`,
      (c) => `${c.opp}에 막혀 트로피를 놓쳤습니다.${c.decider} 선수들은 고개를 숙인 채 시상식을 지켜봤습니다.`,
    ],
    [
      (c) => `${c.opp} 우승 세리머니 지켜본 ${c.club}, 설욕 다짐`,
      (c) => c.pens
        ? `120분 동안 ${withRo(playScore(c))} 맞선 ${josa(c.club, '은/는')} 승부차기에서 ${withRo(c.pens)} 졌습니다. 선수들은 상대의 세리머니를 끝까지 지켜봤습니다.`
        : `${c.cup} 결승에서 ${withRo(c.score)} 진 ${josa(c.club, '은/는')} 상대의 세리머니를 끝까지 지켜봤습니다.${c.decider}`,
    ],
    [
      (c) => `한 경기가 모자랐다… ${c.club}, ${c.cup} 준우승`,
      (c) => `${josa(c.hero, '이/가')} 분전했지만 트로피는 ${josa(c.opp, '이/가')} 가져갔습니다.${c.decider} 팬들은 시상대로 향하는 선수들에게 박수를 보냈습니다.`,
    ],
  ]),
  shootout_win: articles<CupStoryContext>('cup-a-pkw', [
    [
      (c) => `[${c.cup} ${c.stage}] 승부차기 ${c.pens}, ${c.club} ${c.nextStep}`,
      (c) => `120분 동안 ${withRo(c.score)} 승부를 가리지 못했습니다. ${josa(c.club, '은/는')} 승부차기 ${withRo(c.pens)} ${josa(c.opp, '을/를')} 돌려보냈습니다.`,
    ],
    [
      (c) => `11m 앞에서 웃은 쪽은 ${c.club}! ${c.cup} ${c.stage} 승부차기 ${c.pens}`,
      (c) => `연장전까지 ${c.score}. 승부가 갈리자 ${c.club} 선수들이 한꺼번에 골키퍼에게 달려갔습니다.`,
    ],
    [
      (c) => `${c.club}, ${josa(c.opp, '과/와')} 승부차기 끝에 ${c.nextStep}`,
      (c) => `정규시간과 연장전을 합쳐 ${c.score}. 승부차기 ${withRo(c.pens)} ${josa(c.club, '이/가')} 웃었습니다.`,
    ],
    [
      (c) => `떨지 않은 ${c.club} 키커들, 승부차기 ${withRo(c.pens)} ${c.nextStep}`,
      (c) => `${josa(c.opp, '과/와')} 120분을 뛰고도(${c.score}) 결판이 나지 않았습니다. 키커들은 물 한 모금 마시고 차례로 걸어 나갔습니다.`,
    ],
  ]),
  shootout_loss: articles<CupStoryContext>('cup-a-pkl', [
    [
      (c) => `[${c.cup} ${c.stage}] 승부차기 ${c.pens} 석패… ${c.club}, 11m 앞에서 멈췄다`,
      (c) => `120분 동안 ${withRo(c.score)} 맞섰지만 승부차기에서 졌습니다. 선수들은 센터서클에 한참 주저앉아 있었습니다.`,
    ],
    [
      (c) => `120분 버텼지만… ${c.club}, 승부차기로 ${c.cup} 탈락`,
      (c) => `연장까지 ${c.score}. 승부차기 ${withRo(c.pens)} 승리는 ${c.opp}에게 돌아갔습니다.`,
    ],
    [
      (c) => `${c.club}, ${c.cup} ${c.stage}에서 승부차기 눈물`,
      (c) => `${josa(c.opp, '과/와')} 연장까지 ${c.score}. 승부차기는 ${withRo(c.pens)} 끝났고, 실축한 키커 옆에 동료들이 먼저 와 앉았습니다.`,
    ],
    [
      (c) => `지지 않고 떨어졌다… ${c.club}, 승부차기 ${withRo(c.pens)} ${c.cup} 마감`,
      (c) => `${josa(c.club, '은/는')} 120분 동안 ${withRo(c.score)} 맞선 뒤 승부차기에서 밀렸습니다. 기록은 무승부, 결과는 탈락입니다.`,
    ],
  ]),
  extra_time_win: articles<CupStoryContext>('cup-a-etw', [
    [
      (c) => `[${c.cup} ${c.stage}] 연장까지 가서 ${c.score}! ${c.club} ${c.nextStep}`,
      (c) => `90분으로는 모자랐습니다. ${josa(c.club, '이/가')} 연장전에서 ${josa(c.opp, '을/를')} 넘었고, ${c.hero}(평점 ${c.heroRating})${pt(c.hero, '이/가')} 팀에서 가장 빛났습니다.`,
    ],
    [
      (c) => `120분 뛰고 웃은 ${c.club}… ${c.cup} ${c.nextStep}`,
      (c) => `${josa(c.opp, '과/와')}의 연장 승부에서 ${josa(c.club, '이/가')} ${withRo(c.score)} 이겼습니다. 종료 휘슬이 울리자 절반은 그대로 잔디에 누웠습니다.`,
    ],
    [
      (c) => `연장에서 갈린 승부, 웃은 쪽은 ${c.club}`,
      (c) => `${c.cup} ${c.stage}, 최종 스코어 ${c.score}. 다리에 쥐가 난 선수가 여럿 나왔지만 ${josa(c.club, '은/는')} 끝까지 리드를 지켰습니다.`,
    ],
    [
      (c) => `120분 버틴 ${c.club}, ${c.cup} ${c.stage} 연장승`,
      (c) => `연장 후반 시계는 유난히 느리게 갔습니다. ${josa(c.club, '은/는')} ${withRo(c.score)} 이겨 ${c.nextStep}에 성공했습니다.`,
    ],
  ]),
  extra_time_loss: articles<CupStoryContext>('cup-a-etl', [
    [
      (c) => `[${c.cup} ${c.stage}] 연장 끝에 ${c.score}… ${c.club} 탈락`,
      (c) => `90분은 버텼지만 연장전을 넘기지 못했습니다. ${c.cup} 다음 라운드에는 ${josa(c.opp, '이/가')} 올라갑니다.`,
    ],
    [
      (c) => `${c.club}, ${c.opp}에 연장 패배`,
      (c) => `연장 들어 발이 먼저 무거워진 쪽이 졌습니다. 최종 스코어 ${c.score}, ${josa(c.cup, '은/는')} ${c.stage}에서 끝났습니다.`,
    ],
    [
      (c) => `연장전 체력 싸움에서 밀렸다, ${c.club} ${c.cup} 마감`,
      (c) => `${josa(c.opp, '과/와')} 연장까지 가서 ${withRo(c.score)} 졌습니다. 며칠 뒤면 다시 리그 경기라 회복이 급합니다.`,
    ],
    [
      (c) => `90분은 버텼는데… ${c.club}, ${c.cup} ${c.stage}에서 퇴장`,
      (c) => `${josa(c.hero, '이/가')} 분전했지만 연장 승부(${c.score})에서 ${josa(c.opp, '이/가')} 웃었습니다.`,
    ],
  ]),
  cup_exit: articles<CupStoryContext>('cup-a-ext', [
    [
      (c) => `[${c.cup} ${c.stage}] ${c.club}, ${c.opp}에 ${c.score} 패배로 탈락`,
      (c) => `${josa(c.club, '은/는')} ${josa(c.opp, '을/를')} 넘지 못하고 ${c.cup}에서 물러났습니다. 주중 일정이 하나 비었습니다.`,
    ],
    [
      (c) => `${c.club}의 ${c.cup} 도전, ${c.stage}에서 멈췄다`,
      (c) => `리그 ${c.oppRank}위 ${c.opp}에 ${withRo(c.score)} 졌습니다. ${josa(c.hero, '이/가')} 분전했지만 끝내 따라잡지 못했습니다.`,
    ],
    [
      (c) => `트로피 하나 놓쳤다… ${c.club}, ${c.cup} 퇴장`,
      (c) => `${c.opp}에 ${c.score}. "차라리 리그에 집중하자"는 팬과 "컵도 트로피다"라는 팬이 밤새 맞섰습니다.`,
    ],
    [
      (c) => `"리그에 집중하라는 뜻?" ${c.club}, ${c.cup} ${c.stage} 탈락`,
      (c) => `${josa(c.opp, '이/가')} ${withRo(flipped(c.score))} 이겨 다음 라운드로 갔습니다. ${josa(c.club, '은/는')} 일정이 가벼워진 대신 노릴 트로피가 하나 줄었습니다.`,
    ],
  ]),
  cup_exit_rotation: articles<CupStoryContext>('cup-a-rot', [
    [
      (c) => `주전 아꼈다가… ${c.club}, ${c.opp}에 ${c.score} 탈락`,
      (c) => `${josa(c.club, '이/가')} ${c.cup} ${c.stage}에서 주축 ${c.rotated}명(${c.rotatedNames} 등)을 선발에서 뺐고, 졌습니다. 경기 뒤 첫 질문도 선발 명단이었습니다.`,
    ],
    [
      (c) => `"컵대회 버렸나" 주전 ${c.rotated}명 뺀 ${c.club}, ${c.cup} 탈락에 시끌`,
      (c) => `${c.rotatedNames} 등을 쉬게 한 날 ${c.score} 패배가 나왔습니다. 리그를 생각하면 맞는 선택이었다는 쪽과 트로피를 버렸다는 쪽이 갈렸습니다.`,
    ],
    [
      (c) => `${c.club}, 힘 아끼다 ${c.cup} ${c.stage}에서 ${c.opp}에 졌다`,
      (c) => `주축 ${c.rotated}명을 쉬게 한 날, 결과는 ${c.score} 패배였습니다. 다리는 아꼈지만 트로피 하나를 잃었습니다.`,
    ],
    [
      (c) => `${c.rotatedNames} 벤치에 두고 ${c.club} ${c.cup} 탈락`,
      (c) => `${josa(c.opp, '을/를')} 상대로 힘을 아낀 ${josa(c.club, '은/는')} ${withRo(c.score)} 졌습니다. 이제 리그에서 이겨야 그 선택이 맞았던 게 됩니다.`,
    ],
  ]),
  other_champion: articles<CupStoryContext>('cup-a-och', [
    [
      (c) => `[${c.cup} 결승] ${c.winner}, ${josa(c.loser, '을/를')} ${withRo(c.score)} 꺾고 우승`,
      (c) => `${josa(c.winner, '이/가')} ${c.cup} 정상에 올랐습니다.${c.decider} 먼저 짐을 싼 ${josa(c.club, '은/는')} 텔레비전으로 결승을 봤습니다.`,
    ],
    [
      (c) => `${c.cup} 트로피는 ${c.winner}에게… ${c.loser} 준우승`,
      (c) => c.pens
        ? `120분 동안 ${playScore(c)}, 승부차기에서 ${josa(c.winner, '이/가')} ${withRo(c.pens)} 웃었습니다. ${c.club} 팬들은 채널을 일찍 돌렸습니다.`
        : `결승에서 ${josa(c.winner, '이/가')} ${withRo(c.score)} 웃었습니다.${c.decider} ${c.club} 팬들은 채널을 일찍 돌렸습니다.`,
    ],
    [
      (c) => `리그 ${c.winnerRank}위 ${c.winner}, ${c.cup} 우승`,
      (c) => `리그 ${c.loserRank}위 ${josa(c.loser, '을/를')} 결승에서 꺾었습니다.${c.decider} 우승 퍼레이드 동선도 이미 나왔습니다.`,
    ],
    [
      (c) => `${c.cup} 막 내렸다: 챔피언은 ${c.winner}`,
      (c) => c.pens
        ? `${josa(c.winner, '이/가')} ${josa(c.loser, '을/를')} 승부차기로 꺾고 ${josa(c.cup, '을/를')} 가져갔습니다. 120분은 ${playScore(c)}, 승부차기는 ${withRo(c.pens)} 끝났습니다. 시상식이 끝난 뒤에도 관중석 한쪽은 비지 않았습니다.`
        : `${josa(c.winner, '이/가')} ${josa(c.loser, '을/를')} ${withRo(c.score)} 꺾고 ${josa(c.cup, '을/를')} 가져갔습니다.${c.decider} 시상식이 끝난 뒤에도 관중석 한쪽은 비지 않았습니다.`,
    ],
  ]),
  // A last-16 or quarter-final win over a club of our size. Six of them fit in one career, and each closes with
  // another fact about the way ahead: who, when, where, how high in the table, who else is left, how they came through.
  plain_win: articles<CupStoryContext>('cup-a-pln', [
    [
      (c) => `${c.club}, ${josa(c.opp, '을/를')} ${withRo(c.score)} 이기고 ${c.cup} ${c.nextStep}`,
      (c) => told(
        `${c.cup} ${c.stage}에서 할 일을 했습니다.`,
        goalsTold(c, (scorers) => `골은 ${josa(scorers, '이/가')} 넣었습니다.`),
        c.next && `${c.next.stage} 상대는 ${c.next.opp}입니다.`,
      ),
    ],
    [
      (c) => !c.ahead
        ? `${c.cup} ${c.stage} 끝, ${josa(c.club, '이/가')} ${c.opp}전 ${withRo(c.score)} 올라간다`
        : c.ahead.level === 0
          ? `${c.ahead.minute}분 ${c.ahead.name} 선제골, ${c.club} ${c.cup} ${c.nextStep}`
          : `${c.ahead.minute}분 ${c.ahead.name}의 골로 갈렸다, ${c.club} ${c.cup} ${c.nextStep}`,
      (c) => told(
        c.ahead && (c.ahead.level === 0
          ? `${josa(c.ahead.name, '이/가')} 골문을 연 뒤로 ${josa(c.club, '은/는')} 동점을 한 번도 내주지 않았습니다.`
          : `${c.ahead.level}-${c.ahead.level} 동점에서 ${josa(c.ahead.name, '이/가')} 골을 넣었고, 그 뒤로는 동점이 없었습니다.`),
        `${josa(c.opp, '과/와')} 만난 경기는 ${withRo(c.score)} 끝났습니다.`,
        c.next && `${josa(c.next.stage, '은/는')} 리그 ${c.next.round}라운드를 마친 뒤에 열립니다.`,
      ),
    ],
    [
      (c) => `${c.venue === 'away' ? '원정에서' : c.venue === 'home' ? '안방에서' : `${c.stage}에서`} ${c.opp} 돌려세운 ${c.club}, ${c.cup} ${c.nextStep}`,
      (c) => told(
        c.venue === 'away'
          ? `${c.opp}의 안방에서 치른 ${c.cup} ${c.stage}, 결과는 ${c.score} 승리였습니다.`
          : `${c.cup} ${josa(c.stage, '을/를')} ${withRo(c.score)} 이겼습니다.`,
        bestLine(c),
        c.next && (c.next.isHome
          ? `${c.next.stage}에서는 ${josa(c.next.opp, '을/를')} 안방으로 불러들입니다.`
          : `${c.next.stage}에서는 ${c.next.opp} 원정을 떠납니다.`),
      ),
    ],
    [
      (c) => {
        const [us, them] = goalsOfScore(c);
        return them === 0
          ? `실점 없이 ${c.nextStep}, ${c.club} ${c.opp}전 ${c.score}`
          : us - them === 1
            ? `한 골 차로 넘은 ${c.stage}, ${c.club} ${c.cup} ${c.nextStep}`
            : `${c.stage}에서 ${us}골 넣은 ${c.club}, ${c.cup} ${c.nextStep}`;
      },
      (c) => {
        const [, them] = goalsOfScore(c);
        return told(
          them === 0
            ? `${josa(c.opp, '은/는')} 끝까지 ${c.club}의 골문을 열지 못했습니다.`
            : `${josa(c.opp, '을/를')} ${withRo(c.score)} 이겼습니다.`,
          goalsTold(c, (scorers) => `득점자 칸에는 ${josa(scorers, '이/가')} 적혔습니다.`),
          c.next && `${c.next.stage}에서 만날 ${c.next.opp}의 리그 순위는 ${c.next.oppRank}위입니다.`,
        );
      },
    ],
    [
      (c) => `${c.cup}에 남은 ${c.stage === '16강' ? '여덟 팀' : c.stage === '8강' ? '네 팀' : '팀'}, ${c.club}도 있다`,
      (c) => told(
        `${josa(c.club, '은/는')} ${c.stage}에서 ${josa(c.opp, '을/를')} ${withRo(c.score)} 이겼습니다.`,
        c.bestLeft && (c.bestLeft.name === c.club
          ? `남은 팀 가운데 리그 순위는 ${c.bestLeft.rank}위 ${josa(c.club, '이/가')} 가장 높습니다.`
          : `남은 팀 가운데 리그 순위가 가장 높은 팀은 ${c.bestLeft.rank}위 ${c.bestLeft.name}입니다.`),
      ),
    ],
    [
      (c) => c.beaten
        ? `${c.beaten} 다음은 ${c.opp}, ${c.club} ${c.cup} ${c.nextStep}`
        : `올 시즌 ${c.cup} 첫 경기, ${josa(c.club, '이/가')} ${josa(c.opp, '을/를')} 넘었다`,
      (c) => told(
        c.beaten
          ? `${josa(c.beaten, '을/를')} 떨어뜨리고 올라온 ${c.club}, 이번에는 ${josa(c.opp, '을/를')} ${withRo(c.score)} 이겼습니다.`
          : `${c.stage}부터 시작한 ${c.club}의 첫 경기는 ${c.score} 승리로 끝났습니다.`,
        c.next?.beat && (c.next.beat.pens
          ? `${c.next.stage} 상대 ${josa(c.next.opp, '은/는')} ${josa(c.next.beat.name, '과/와')} 승부차기까지 가서 올라왔습니다.`
          : `${c.next.stage} 상대 ${josa(c.next.opp, '은/는')} ${josa(c.next.beat.name, '을/를')} ${withRo(c.next.beat.score)} 이기고 올라왔습니다.`),
      ),
    ],
  ]),
};

// ═══════════════════════════════════════════════════════════════════════════
// 2) DOMESTIC CUP COMMUNITY COMMENT VOICE POOLS
// ═══════════════════════════════════════════════════════════════════════════

export type CupToneGroup = 'preview' | 'up' | 'down' | 'neutral' | 'plain';

type CupC = (c: CupStoryContext) => string;

const CUP_PREVIEW_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    (c) => `${c.cup} ${c.stage}까지 왔으면 무조건 트로피 들고 와야지. 아끼지 말고 다 내보내자`,
    (c) => `${c.ourStar} 컨디션만 괜찮으면 이긴다. 난 믿는다`,
    (c) => `이번 주는 일 다 미뤄놨다 ㅋㅋ ${c.opp}전 본방 사수 간다`,
    () => `단판은 기세 싸움임. 먼저 넣는 쪽이 우리면 된다`,
    () => `올 시즌 트로피 하나는 여기서 꼭 챙기자 제발`,
    (c) => `유니폼 세탁 완료, ${c.stage} 응원 준비 끝 ㅋㅋㅋ`,
    (c) => `${c.opp}? 하던 대로만 하면 된다`,
    () => `우리 애들 큰 경기에서 안 쪼는 거 다들 알잖아`,
  ],
  rival: [
    (c) => `${c.opp} 팬인데 솔직히 ${c.oppStar}만 살아나면 해볼 만하다고 봄 ㅋ`,
    (c) => `${c.club} 팬들 김칫국 그만 마셔라. ${josa(c.stage, '은/는')} 순위표랑 상관없다`,
    (c) => `${c.opp} 팬인데 우리 ${c.oppStar} 막을 사람은 있냐? ㅋㅋ`,
    (c) => `이번엔 ${josa(c.opp, '이/가')} ${c.cup} 들 차례임`,
    (c) => `${c.club} 뒷공간 넓은 거 ${c.opp} 팬들도 다 봤다 ㅋ 각오해라`,
    () => `단판이라 한 번 삐끗하면 끝인데 자신 있나 보네 ㅎㅎ`,
    () => `경기 끝나고도 그 자신감 유지하길 ㅋㅋ`,
    (c) => `${c.oppStar} 한 방이면 끝나는 경기다 기억해 둬라`,
  ],
  analyst: [
    (c) => `${c.oppStar} 옆에 한 명 붙이느냐, 패스 길을 막느냐가 관건. 중원에서 밀리면 위험하다`,
    () => `단판은 먼저 넣은 팀이 유리함. 초반 20분을 버티는 게 아니라 이겨야 된다`,
    () => `연장까지 갈 수 있으니 교체 카드 한 장은 남겨둬야 함`,
    (c) => `리그로는 우리 ${c.userRank}위, ${c.opp} ${c.oppRank}위지만 컵은 누가 덜 지쳤느냐가 더 큼`,
    () => `세트피스 조심해야 됨. 큰 경기일수록 코너킥 하나로 갈린다`,
    (c) => `${c.ourStar} 쪽으로만 공 몰아주면 금방 막힌다. 반대쪽도 써야 함`,
    () => `승부차기 갈 수도 있으니까 키커 순서 미리 정해놔라`,
    () => `상대가 내려앉으면 크로스만 올리지 말고 안으로 파고들어야 함`,
  ],
  meme: [
    (c) => `${c.stage} 전날 설레발 금지령 발동합니다 ㅋㅋㅋ 다들 입 닫아`,
    () => `벌써 우승 퍼레이드 동선 짜는 사람 있으면 자수해라 ㅋㅋ`,
    (c) => `${c.cup} 트로피 닦을 걸레 준비 완료 (설레발 아님)`,
    () => `내일 연차 낸 사람 손 ㅋㅋㅋ`,
    () => `치킨 두 마리 예약함. 이기면 축하, 지면 위로 치킨 ㅋㅋ`,
    () => `심장약 챙겨라. 단판은 원래 이렇게 보는 거다`,
    () => `이 경기 지면 나 일주일 커뮤 안 들어온다 ㅋㅋ`,
    (c) => `${c.oppStar} 축구화 한 짝만 경기 날 없어지게 해주세요 (진심)`,
  ],
};

const CUP_UP_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    () => `이게 우리 팀이다!!! 오늘 같은 날 때문에 축구 본다`,
    (c) => `${c.hero} 오늘 진짜 미쳤다. 평점 ${c.heroRating}도 짜게 준 거임`,
    () => `소리 지르다 목 쉬었다 ㅋㅋㅋ 이 맛에 컵대회 본다`,
    (c) => `${c.nextStep}!! 이 기세 그대로 가자`,
    () => `중계 끝났는데 아직 TV 앞에 앉아 있음 ㅠㅠ`,
    () => `우리 애들 큰 경기에서 안 쫄더라. 많이 컸다`,
    () => `오늘 경기 보고 다시 반했다. 유니폼 하나 더 산다`,
    () => `오늘만큼은 꿈 좀 크게 꿔도 된다`,
    () => `다들 오늘은 그냥 즐겨라 ㅋㅋ 분석은 내일 하자`,
    (c) => `${c.score}. 이 숫자 평생 기억할 듯`,
  ],
  rival: [
    (c) => `${c.opp} 팬인데 할 말이 없다… 오늘은 인정`,
    (c) => `${c.opp} 팬인데 선발 명단 보고 이미 불안했음 ㅠㅠ`,
    (c) => `${c.oppStar} 오늘 뭐 했냐 진짜… 제일 필요할 때 안 보이네`,
    () => `운 좋게 이긴 거 가지고 너무 좋아하지 마라 ㅋ`,
    () => `단판이라 그런 거임. 다음에 다시 붙자`,
    () => `판정 몇 개 이상하던데 그건 그냥 넘어가냐?`,
    (c) => `${c.club} 축하는 해줌… 근데 이 기세 오래 못 간다 ㅋㅋ`,
    (c) => `${c.opp} 팬인데 우리 게시판 오늘 문 닫습니다 ㅠ`,
    (c) => `솔직히 ${c.club} 오늘 잘했다. 질 만해서 졌음`,
    (c) => `${c.opp} 팬인데 우리 수비 보다가 10년은 늙었다…`,
  ],
  analyst: [
    () => `들어갈 때 들어가고 쉴 때 쉬더라. 완급 조절이 좋았다`,
    (c) => `${josa(c.hero, '이/가')} 버텨주니까 나머지가 편하게 뛰더라. 이런 날은 이름값을 함`,
    () => `선수마다 자기 할 일을 헷갈려 하지 않더라. 준비한 티가 남`,
    () => `급하게 안 가고 끝까지 자기 경기 한 게 컸음`,
    (c) => `${c.oppStar} 쪽으로 가는 패스 길을 먼저 끊은 게 컸다`,
    () => `공 없을 때 뛰어 준 애들이 많았음. 티 안 나는데 이게 제일 큼`,
    () => `토너먼트는 결국 끝까지 버티는 팀이 올라간다`,
    () => `주전들 많이 뛰었으니까 다음 리그 경기는 좀 쉬게 해줘야 함`,
    () => `단판은 결국 실수를 덜 한 쪽이 이김. 오늘이 딱 그랬다`,
    () => `벤치도 같이 뛰는 것처럼 계속 소리치더라. 분위기부터 달랐음`,
  ],
  meme: [
    () => `기분 좋아서 냉장고 맥주 다 털어 마심 ㅋㅋㅋㅋ`,
    (c) => `${c.opp} 팬들 단체로 로그아웃 ㅋㅋㅋ`,
    () => `방금 옆집에서 박수 소리 들림. 이웃도 우리 팬이었네 ㅋㅋ`,
    (c) => `${c.hero} 동상 어디에 세울지 투표 받습니다`,
    () => `새로고침만 몇 번째 누르는 중 ㅋㅋㅋ 읽은 글 또 읽음`,
    () => `계단 오르다 말고 폰만 보고 있었음. 뒤에 줄 생김`,
    (c) => `오늘만큼은 ${c.club} 팬이라 행복합니다 ㅋㅋ`,
    () => `내일 출근길 발걸음 가볍다~`,
    () => `진열장 자리 하나 비워놔라 ㅋㅋㅋ`,
    () => `우리 집 강아지도 세리머니 같이 함`,
  ],
};

const CUP_DOWN_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    () => `너무 아프다… 그래도 다음 경기 또 본다`,
    (c) => `오늘은 잠 안 올 듯. ${josa(c.cup, '은/는')} 진짜 들고 싶었는데`,
    () => `선수들 고개 숙이지 마라. 아직 리그 있다`,
    (c) => `져도 우리 팀이다. ${c.cup} 얘기만 며칠 하지 말자`,
    (c) => `${c.opp} 이름은 수첩에 적어 뒀다. 오늘은 여기까지만 함`,
    (c) => `${c.hero} 혼자 애쓰는 거 보고 미안했다`,
    () => `오늘도 끝까지 남아서 박수 쳐주고 왔다`,
    () => `이제 리그에서 다 쏟아붓자`,
    () => `오늘은 욕하지 말고 쉬자. 내일부터 다시 응원`,
    (c) => `${c.cup} 진 것보다 선수들 표정이 더 마음 아프다`,
  ],
  rival: [
    (c) => `${c.opp} 팬입니다~ 오늘 잘 먹었습니다 ㅋㅋ`,
    (c) => `${c.club} 꼴좋다 ㅋㅋㅋ 그러게 왜 까불어`,
    (c) => `${c.club} 팬들 경기 전 자신감 다 어디 갔냐 ㅋ`,
    (c) => `${c.opp}에 ${josa(c.oppStar, '이/가')} 있는데 되겠냐 ㅋ`,
    () => `우승 타령하던 사람들 지금 조용하네 ㅋㅋㅋ`,
    () => `단판은 이렇게 한 방에 간다. 교훈 얻어가라 ㅋ`,
    (c) => `미안한데 오늘 밤은 ${josa(c.opp, '이/가')} 주인공이다 ㅎㅎ`,
    (c) => `${c.club} 오늘 같으면 리그도 걱정해라 ㅋ`,
    () => `솔직히 이렇게 웃게 될 줄은 몰랐다 ㅎㅎ`,
    (c) => `${c.opp} 팬입니다. 우리 게시판 오늘 축제인데 놀러 오세요 ㅋㅋ`,
  ],
  analyst: [
    () => `안 풀릴 때 꺼낼 플랜 B가 안 보였음. 단판에서 이게 치명적`,
    () => `단판은 한 번 흐름을 넘겨주면 되찾기가 어렵다`,
    (c) => `${c.oppStar} 견제가 느슨했음. 불안한 장면은 거의 거기서 나옴`,
    () => `다리 풀린 선수가 화면으로도 보였음. 며칠은 쉬게 해야 된다`,
    () => `급하니까 라인이 올라가고, 라인이 올라가니까 뒤가 비고. 늘 이 순서임`,
    () => `뒤에서 나가는 첫 패스부터 급했음. 마음이 앞서면 꼭 이렇게 된다`,
    () => `누가 누구를 막는지부터 다시 정해야 됨. 서로 미루는 것처럼 보일 때가 있었음`,
    () => `일정 하나 줄었으니 리그 체력은 좀 벌었다. 위로가 되진 않지만`,
    () => `이런 경기는 내용보다 결과만 남는다. 컵대회가 그래서 무섭다`,
    () => `오늘 진 건 오늘로 끝내야 됨. 리그까지 끌고 가면 더 손해다`,
  ],
  meme: [
    () => `라면 불어 터진 줄도 몰랐다 ㅠ`,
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
    (c) => c.winnerRank > c.loserRank ? `${josa(c.winner, '이/가')} ${josa(c.loser, '을/를')} 이기네. 단판은 진짜 모른다` : `${josa(c.winner, '이/가')} 끝까지 갔네. 단판도 이길 팀이 이기긴 한다`,
    () => `남 일 아니다. 우리도 컵만 가면 심장이 쪼그라듦`,
    (c) => `${c.winner} 기세 무섭네. 만나면 조심해야겠다`,
    () => `남의 팀 경기는 마음 편하게 봐서 좋다 ㅋㅋ`,
    (c) => `${c.winner} 저 팀 요즘 잘하더라`,
    () => `이래서 단판 토너먼트가 재밌는 거지`,
  ],
  rival: [
    (c) => `${c.loser} 팬인데 오늘 경기 그냥 지우고 싶다…`,
    (c) => `${c.loser} 감독 오늘 선발 왜 그렇게 냈냐 진짜`,
    (c) =>
      c.winnerRank > c.loserRank
        ? `${c.loser} 팬인데 ${c.winner}한테 이걸 지냐… 할 말이 없다`
        : c.stage === '결승'
          ? `${c.loser} 팬인데 ${josa(c.winner, '이/가')} 역시 강하더라. 그래도 결승 구경은 잘했다`
          : `${c.loser} 팬인데 ${c.winner} 만난 것부터가 대진 운이 없었다`,
    (c) =>
      c.loserRank <= 6
        ? `리그에서 잘하면 뭐 하냐 컵에서 이렇게 무너지는데`
        : c.loserRank >= 14
          ? `${c.loser} 팬입니다. 리그도 급한데 컵까지 이러면 갈 데가 없다`
          : `${c.loser} 팬인데 이 컵이 제일 가까운 트로피였다…`,
    (c) => `${c.loser} 게시판 새 글이 안 올라옴 ㅠㅠ`,
    (c) => `솔직히 ${c.winner} 오늘 잘하긴 했다 인정`,
  ],
  analyst: [
    (c) => `${josa(c.winner, '은/는')} 급할 때도 공을 막 걷어내지는 않더라`,
    (c) => `리그로는 ${c.winner} ${c.winnerRank}위, ${c.loser} ${c.loserRank}위. 단판은 준비 많이 한 쪽이 이긴다`,
    (c) => `${josa(c.loser, '은/는')} 급해졌을 때 꺼낼 카드가 없었다`,
    (c) => `체력 관리 잘한 팀이 웃는 게 토너먼트임. ${c.winner} 운영이 영리했다`,
    () => `컵은 벤치까지 잘해야 이기는 대회임`,
    (c) => `${c.winner} 공 뺏고 나가는 속도 좋더라`,
  ],
  meme: [
    (c) => `오늘 자 ${c.cup} 팝콘 튀겨서 봤다 ㅋㅋㅋ`,
    (c) => `${c.loser} 팬들 지금 단체로 이불킥 중 ㅋㅋ`,
    () => `내 예측은 오늘도 틀렸습니다 ㅋㅋ`,
    (c) => `${c.winner} 선수들 오늘 밤 회식 각이네 ㅋㅋ`,
    () => `남의 집 불구경이 제일 재밌다 ㅋㅋ`,
    (c) => c.winnerRank > c.loserRank ? `스코어만 보고 앱 고장 난 줄 ㅋㅋㅋ` : `우승 퍼레이드 때문에 내일 길 막히겠네 ㅋㅋ`,
  ],
};

/** Under an ordinary win: a good evening, no miracle. Our own side speaks up to twice under one story. */
const CUP_PLAIN_LINES: Record<StoryCommentVoice, readonly CupC[]> = {
  diehard: [
    () => `컵은 이렇게 티 안 나게 하나씩 올라가는 게 제일 좋다`,
    () => `평일 저녁 하나 통째로 썼는데 이겼으니 됐다`,
    () => `이런 경기 안 놓치는 게 은근히 어렵다. 잘했다`,
    (c) => `${c.nextStep} 확인했으니 이제 잔다. 다들 고생했다`,
    () => `올 시즌은 컵도 마지막까지 보고 싶다`,
    (c) => `${c.opp}전 앞두고 걱정했던 거 다 취소함`,
    (c) => c.next ? `${c.next.stage} 상대 ${c.next.opp}. 일정표에 벌써 적어 놨다` : `다음 컵 경기 날짜부터 찾아본다`,
    (c) => `크게 신날 일은 아닌데 스코어를 자꾸 다시 본다. ${c.score}`,
    (c) => c.venue === 'away' ? `원정 버스에서 자다 깼는데 이긴 게 꿈이 아니네` : `이긴 날은 유니폼 빨래도 안 귀찮다`,
    (c) => `${c.hero} 오늘도 제일 먼저 눈에 들어오더라`,
    () => `리그 보랴 컵 보랴 바쁘다. 이런 걸로 바쁜 건 환영`,
    (c) => `${c.cup}에서 우리 이름 안 지워지는 거 보는 재미로 산다`,
  ],
  rival: [
    (c) => `${c.opp} 팬인데 이제 리그만 본다. 저녁 하나 비었네`,
    (c) => `${c.opp} 팬인데 우리 떨어뜨렸으면 끝까지 가라. 중간에 지면 더 억울하다`,
    () => `우승까지는 아직 멀었다 ㅋ 대진표나 한 번 더 봐라`,
    (c) => `${c.opp} 팬인데 끝나자마자 유니폼 위에 점퍼부터 입었다`,
    (c) => `${c.opp} 팬인데 졌는데 화도 안 난다. 그게 더 무섭다`,
    (c) => `${c.opp} 팬인데 컵은 원래 안 챙겨 본다 (방금 다 봤음)`,
    (c) => c.next ? `${c.next.opp} 팬인데 ${josa(c.next.stage, '은/는')} 이렇게 안 끝난다. 상대가 우리잖아` : `${c.opp} 팬인데 하이라이트 알림부터 껐다`,
  ],
  analyst: [
    () => `컵은 한 번 지면 일정표에서 통째로 사라진다. 이긴 걸로 할 일은 한 거임`,
    (c) => c.oppRank > c.userRank
      ? `리그 ${c.oppRank}위 ${c.opp}, 이겨야 하는 상대였고 이겼음. 그거면 됨`
      : `리그에서는 ${josa(c.opp, '이/가')} ${c.oppRank}위로 우리보다 위다. 가볍게 볼 승리는 아님`,
    (c) => c.next ? `${c.next.opp} 최근 경기부터 찾아본다. ${josa(c.next.stage, '은/는')} 또 다른 경기임` : `다음 상대 최근 경기부터 찾아봐야 됨`,
    (c) => goalsOfScore(c)[1] === 0 ? `안 먹히면 안 떨어진다. 무실점이 제일 큼` : `이기긴 했는데 내준 골 장면은 한 번 더 봐야 됨`,
    () => `컵 일정이 하나 더 생겼으니 다음 리그 경기 선발부터 다시 따져 봐야 됨`,
    (c) => c.rotated >= 3 ? `주전 ${c.rotated}명 선발에서 빼고 이겼음. 리그까지 편해진다` : `선발 명단만 봐도 컵을 어떻게 생각하는지 보이더라`,
    () => `나중에 돌아보면 이런 날 이겨 둔 게 컸다는 말이 꼭 나온다`,
  ],
  meme: [
    () => `컵 대진표에 색칠 한 칸 더 했다`,
    (c) => `친구가 어디 이겼냐고 묻길래 ${josa(c.opp, '이라/라')}고 또박또박 말해줌`,
    () => `대진표 접어서 휴대폰 케이스 뒤에 넣고 다니는 중`,
    () => `이겼는데 다들 왜 이렇게 침착하냐. 나만 소리 질렀냐`,
    (c) => goalsOfScore(c)[0] <= 2 ? `${goalsOfScore(c)[0]}골 넣은 기념으로 ${goalsOfScore(c)[0]}+1 음료 사 왔다` : `넣은 골 수대로 만두 쪘다가 배 터지는 중`,
    () => `컵 하는 날인 줄 모르고 약속 잡았다가 화장실에서 문자 중계로 봄`,
    (c) => c.next ? `${c.next.stage} 날짜 보고 회식 있는 날인지부터 확인함` : `다음 경기 날짜 보고 회식 있는 날인지부터 확인함`,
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
  plain: buildVoicePools('cup-c-pln', CUP_PLAIN_LINES),
};

export const CUP_KIND_TONE: Record<CupStoryKind, CupToneGroup> = {
  giant_kill_win: 'up',
  giant_kill_victim: 'down',
  other_upset: 'neutral',
  sf_preview: 'preview',
  strong_win: 'up',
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
  plain_win: 'plain',
};

// ═══════════════════════════════════════════════════════════════════════════
// 3) DOMESTIC CUP COMMUNITY BOARD POSTS
// ═══════════════════════════════════════════════════════════════════════════

export const CUP_POST_TEMPLATES: Record<'up' | 'down', readonly StoryPostTemplate<CupStoryContext>[]> = {
  up: [
    {
      id: 'cup-p-up-1',
      boardTag: '경기후기',
      title: (c) => `${c.cup} ${c.stage} ${c.opp}전 ${c.score} 후기 (김)`,
      body: (c) =>
        `${c.hero} 평점 ${c.heroRating} 받을 만했다. 단판이라 다들 굳어 있을 줄 알았는데 오히려 우리가 더 침착했음. 결과는 ${c.nextStep}!`,
      comments: (c) => [
        { text: `후기 개추. ${c.hero} 얘기 더 써줘라` },
        { text: `${c.opp} 팬들 오늘 조용하네 ㅋㅋ` },
        { text: `ㄴ 원래 지면 다 잠수 탐 ㅋㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-2',
      boardTag: '실시간',
      hotWeight: 2,
      title: (c) => `${c.cup} ${c.nextStep}!!! 다들 살아있냐 ㅋㅋㅋ`,
      body: (c) => `${c.opp}전 ${c.score}. 끝나고 다리에 힘이 풀려서 한참 앉아 있었다. ${c.club} 팬 하길 잘했다 진짜`,
      comments: (c) => [
        { text: `살아있다 ㅋㅋㅋ 목은 죽었다` },
        { text: `${c.hero} 나온 장면만 골라서 다시 보는 중` },
        { text: `ㄴ 나도 ㅋㅋ 잠은 다 잤다`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-3',
      boardTag: '개념글',
      title: (c) => `[분석] ${josa(c.club, '이/가')} ${c.cup} ${c.stage}에서 ${josa(c.opp, '을/를')} 잡은 이유 세 가지`,
      body: (c) =>
        `1. ${c.oppStar} 쪽으로 가는 패스를 먼저 끊음 2. ${josa(c.hero, '이/가')} 중심을 잡아줌 3. 급할 때도 안 서두름. 단판은 이렇게 이기는 거다`,
      comments: () => [
        { text: `캡처했다. 다음 상대한테는 보여주지 마라` },
        { text: `3번 ㅇㅈ 예전 같았으면 막판에 우왕좌왕했음` },
        { text: `ㄴ 그게 제일 많이 달라짐`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-4',
      boardTag: '갈드컵',
      title: (c) => `${c.cup} ${c.nextStep}했는데 아직도 우리 팀 거품이라는 사람?`,
      body: (c) => `${c.opp} 상대로 ${c.score}. 이 정도 했으면 인정할 때도 되지 않았냐`,
      comments: (c) => [
        { text: `거품론자들 오늘 다 숨었음 ㅋㅋ` },
        { text: `${c.opp} 팬인데 오늘은 인정한다` },
        { text: `ㄴ 오 훈훈하네 ㅋㅋ 추천 하나 누르고 간다`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-5',
      boardTag: '속보',
      title: (c) => `${c.opp} 게시판 반응 모음.txt (${c.cup} ${c.stage} ${c.score})`,
      body: (c) => `"감독 나가라" "${c.oppStar} 뭐 했냐" "컵대회 안 본다" ㅋㅋㅋ 다들 잠은 안 자고 싸우는 중`,
      comments: () => [
        { text: `팝콘 튀기는 중 ㅋㅋ` },
        { text: `너무 놀리지 마라 업보 돌아온다` },
        { text: `ㄴ ㄹㅇ 설레발은 금지 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-up-6',
      boardTag: '경기후기',
      title: (c) => `${c.cup} ${c.stage} 보고 왔다 ㅠㅠ 아직도 손 떨림`,
      body: (c) => `${c.score}, 끝나는 휘슬 울리는 순간 모르는 옆 사람이랑 껴안음 ㅋㅋ 목 다 쉬었다`,
      comments: () => [
        { text: `이 맛에 축구 보는 거지` },
        { text: `부럽다 ㅠㅠ 다음엔 나도 간다` },
        { text: `ㄴ 다음엔 같이 가자. 나도 모르는 사람 껴안아 보고 싶다`, isReply: true },
      ],
    },
  ],
  down: [
    {
      id: 'cup-p-down-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (c) => `${c.cup} ${c.stage}에서 끝났다… 다들 괜찮냐`,
      body: (c) => `${c.opp}한테 ${c.score}. 신나서 내일 연차까지 냈는데 뭐 하지`,
      comments: () => [
        { text: `안 괜찮다. 오늘은 그냥 잔다` },
        { text: `취소하고 출근해라. 집에 있으면 더 생각난다` },
        { text: `ㄴ 이게 맞다 ㅠㅠ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-2',
      boardTag: '갈드컵',
      title: (c) => `${c.opp}전 ${c.score}, 감독 책임이냐 선수 책임이냐`,
      body: () => `솔직히 반반이라고 본다. 너네 생각은?`,
      comments: () => [
        { text: `감독 7 선수 3. 안 풀릴 때 바꾸는 게 없었음` },
        { text: `선수들 몸이 무거워 보이던데 너무 많이 뛰게 한 거 아니냐` },
        { text: `ㄴ 결국 그것도 감독 몫 아니냐 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-3',
      boardTag: '개념글',
      title: (c) => `[분석] ${c.cup} ${c.stage} ${c.opp}전, 왜 졌나`,
      body: (c) =>
        `1. 안 풀릴 때 꺼낼 게 없었음 2. ${c.oppStar} 쪽 견제가 느슨 3. 다들 마음만 급함. 리그에서 똑같이 하면 안 된다`,
      comments: () => [
        { text: `2번 ㄹㅇ 거기서 계속 불안했음` },
        { text: `쓰느라 고생했다. 두 번은 못 읽겠다 ㅠ` },
        { text: `ㄴ 나는 세 번 읽었다. 읽을수록 화난다`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-4',
      boardTag: '경기후기',
      title: (c) => `${c.opp}전 보고 잠이 안 온다… ${c.score}`,
      body: (c) => `끝나고 ${josa(c.hero, '이/가')} 혼자 잔디에 앉아 있던 장면이 자꾸 생각남. 누가 좀 일으켜 주지`,
      comments: () => [
        { text: `주장이 가서 어깨 두드려 주더라` },
        { text: `그 장면 때문에 욕하려다 참았다` },
        { text: `ㄴ 리그에서 웃자 제발`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-5',
      boardTag: '속보',
      title: (c) => `${c.club} 게시판 지금 난리 남 (${c.cup} ${c.stage} ${c.score})`,
      body: (c) => `${c.opp}한테 지고 30분 만에 글이 몇 페이지째냐. 감독 바꾸자는 사람 반, 선수가 문제라는 사람 반`,
      comments: () => [
        { text: `경질은 오버다 리그 성적 보고 판단하자` },
        { text: `오늘은 욕해도 된다 그만큼 아팠다` },
        { text: `ㄴ 내일이면 또 갓독님 할 거면서 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'cup-p-down-6',
      boardTag: '실시간',
      title: (c) => `${josa(c.cup, '은/는')} 이제 없는데 차라리 리그엔 득 아니냐`,
      body: () => `주중에 쉴 수 있잖아. 물론 이렇게라도 생각해야 잠이 옴`,
      comments: () => [
        { text: `정신승리 같지만 맞는 말이긴 함` },
        { text: `쉬는 날 늘어서 좋다는 선수는 한 명도 없을걸` },
        { text: `ㄴ 대신 우리도 저녁이 하루 비잖아 ㅋㅋ`, isReply: true },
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
      (t) => `[프리뷰] ${t.matchRound}R ${t.club} vs ${t.rival}, 승점 6점짜리 경기`,
      (t) => `${t.rank}위 ${josa(t.club, '과/와')} ${t.rivalRank}위 ${josa(t.rival, '이/가')} 맞붙습니다. ${t.gapLine} 최근 5경기 ${t.club} ${t.form}, ${t.rival} ${t.rivalForm}. 경계 대상은 ${t.rivalStar}(${t.rivalStarStat})입니다.`,
    ],
    [
      (t) => `${t.club}-${t.rival} ${t.gapTag}, 다음 리그 경기에서 직접 붙는다`,
      (t) => `${t.gapLine} ${t.rival}에는 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '이/가')}, ${t.club}에는 ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '이/가')} 있습니다. 이기는 쪽은 승점 3점을 벌고 상대의 3점까지 막습니다.`,
    ],
    [
      (t) => `${t.club}, ${josa(t.rival, '과/와')} 맞대결… 승점 6점이 걸렸다`,
      (t) => `${t.matchRound}R 최대 빅매치입니다. ${t.gapLine} 최근 흐름은 ${t.club} ${t.form} 대 ${t.rival} ${t.rivalForm}. 경계 대상은 ${t.rivalStar}(${t.rivalStarStat}).`,
    ],
    [
      (t) => `${t.rivalStar} 경계령… ${t.club}, 우승 경쟁자 ${t.rival} 만난다`,
      (t) => `${t.rival}에서는 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '을/를')} 조심해야 합니다. ${t.gapLine} ${t.club} 코치진은 그의 최근 경기 영상을 몇 번이나 돌려 봤습니다.`,
    ],
    [
      (t) => `${t.rank}위 ${t.club} vs ${t.rivalRank}위 ${t.rival}, 최근 5경기는 ${t.form} 대 ${t.rivalForm}`,
      (t) => `${t.gapLine} 상위권끼리 붙으면 승점 3점이 6점이 됩니다. ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '을/를')} 묶고 ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '이/가')} 터져야 합니다.`,
    ],
  ]),
  six_win: articles<TitleRaceContext>('trc-a-win', [
    [
      (t) => `[우승 경쟁] ${t.club}, 맞수 ${t.rival} ${t.score} 제압`,
      (t) => `${t.hero}(평점 ${t.heroRating})${pt(t.hero, '이/가')} 맞대결에서 팀 최고 평점을 받았습니다. ${t.gapLine} ${restLine(t)}`,
    ],
    [
      (t) => `"이래서 우승 경쟁한다" ${t.club}, ${josa(t.rival, '과/와')}의 빅매치 ${t.score} 승리`,
      (t) => `상위권 맞대결에서 승점 3점을 챙겼습니다. ${t.gapLine} ${josa(t.club, '은/는')} 승점 ${t.points}점으로 ${t.rank}위입니다.`,
    ],
    [
      (t) => `${t.hero} 날고 ${t.club} 웃었다, ${t.rival}전 ${t.score}`,
      (t) => `${josa(t.rivalStar, '이/가')} 버틴 ${josa(t.rival, '을/를')} 넘었습니다. 휘슬이 울리자 ${t.club} 벤치가 먼저 뛰어나왔습니다. ${t.gapLine}`,
    ],
    [
      (t) => `${t.rival} 응원석 조용해졌다… ${t.club} ${t.score} 승리`,
      (t) => `순위표에서 가장 신경 쓰이던 상대를 직접 눌렀습니다. ${t.gapLine}`,
    ],
  ]),
  six_draw: articles<TitleRaceContext>('trc-a-drw', [
    [
      (t) => `[우승 경쟁] ${t.club} vs ${t.rival}, ${t.score} 무승부`,
      (t) => `승점 1점씩 나눠 가졌습니다. ${t.gapLine} ${restLine(t)}`,
    ],
    [
      (t) => `빅매치에 승자는 없었다… ${t.club}-${t.rival} ${t.score}`,
      (t) => `${t.hero}(평점 ${t.heroRating})${pt(t.hero, '이/가')} 분전했지만 승부를 가르지 못했습니다. ${t.gapLine}`,
    ],
    [
      (t) => `한 발도 물러서지 않았다, ${t.club}·${t.rival} ${t.score}`,
      (t) => `상위권 맞대결은 승자 없이 끝났습니다. 양 팀 선수들은 악수만 나누고 말없이 들어갔습니다. ${t.gapLine}`,
    ],
    [
      (t) => `아쉬움 반 안도 반, ${t.club} ${josa(t.rival, '과/와')} 비겼다`,
      (t) => `${t.score}. 이기지도 지지도 않은 90분이었습니다. ${t.gapLine} ${josa(t.club, '은/는')} ${t.rank}위입니다.`,
    ],
  ]),
  six_loss: articles<TitleRaceContext>('trc-a-los', [
    [
      (t) => `[우승 경쟁] ${t.club}, ${t.rival}에 ${t.score} 패배… 승점 3점 헌납`,
      (t) => `우승을 다투는 상대에게 직접 승점을 내줬습니다. ${t.gapLine} ${restLine(t)}`,
    ],
    [
      (t) => t.rank === 1 ? `뼈아픈 맞대결 패배, ${josa(t.club, '은/는')} 그래도 1위` : `뼈아픈 맞대결 패배, ${t.club} 우승 경쟁 빨간불`,
      (t) => `${josa(t.rival, '을/를')} 상대로 ${withRo(t.score)} 졌습니다. ${t.gapLine} 최근 5경기 성적은 ${t.form}입니다.`,
    ],
    [
      (t) => `${t.rival} 웃고 ${t.club} 울었다, 맞대결 ${t.score}`,
      (t) => `${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '을/를')} 앞세운 ${josa(t.rival, '이/가')} 승점 3점을 가져갔습니다. ${t.gapLine}`,
    ],
    [
      (t) => `${t.club}, ${t.rival}전 ${t.score}… 순위표 ${t.rank}위`,
      (t) => `상위권 맞대결에서 졌습니다. ${t.gapLine} 경기장을 나서는 팬들의 표정이 무겁습니다.`,
    ],
  ]),
  retake_first: articles<TitleRaceContext>('trc-a-rtk', [
    [
      (t) => `${t.club}, ${t.round}R 리그 1위로 올라섰다! ${t.prevLeader} 추월`,
      (t) => `${josa(t.club, '이/가')} ${t.round}라운드 결과로 리그 1위에 올랐습니다. 승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}입니다.`,
    ],
    [
      (t) => `순위표 맨 위가 바뀌었다, ${josa(t.prevLeader, '을/를')} 밀어낸 ${t.club}`,
      (t) => `선두 싸움에서 ${josa(t.club, '이/가')} 앞으로 나섰습니다. 승점 ${t.points}점, 2위와는 ${t.leadTag}입니다.`,
    ],
    [
      (t) => `승점 ${t.points}점 ${t.club}, 리그 선두로`,
      (t) => `${t.round}R이 끝난 순위표에서 ${josa(t.club, '이/가')} 가장 위에 있습니다. 최근 5경기 성적은 ${t.form}입니다.`,
    ],
    [
      (t) => `"순위표 캡처하세요" ${t.club}, ${t.round}R 1위 등극`,
      (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 앞세운 ${josa(t.club, '이/가')} 선두에 섰습니다. 바로 뒤에는 ${josa(t.chaser, '이/가')} ${josa(t.leadTag, '으로/로')} 붙어 있습니다.`,
    ],
  ]),
  stretch_away: articles<TitleRaceContext>('trc-a-str', [
    [
      (t) => `2위와 ${t.lead}점 차, ${t.club} 달아난다`,
      (t) => `${t.round}R까지 승점 ${t.points}점. 2위 ${josa(t.chaser, '은/는')} ${t.rivalPoints}점에 머물렀습니다. ${restLine(t)}`,
    ],
    [
      (t) => `"따라올 테면 따라와 봐" ${t.club}, ${t.lead}점 차 선두`,
      (t) => `최근 5경기 ${t.form}. 2위 ${josa(t.chaser, '과/와')}의 간격이 한 라운드 만에 더 벌어졌습니다.`,
    ],
    [
      (t) => `2위와 격차 ${t.lead}점! ${t.round}R 순위표 맨 위는 ${t.club}`,
      (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 앞세운 ${josa(t.club, '이/가')} 승점을 차곡차곡 쌓고 있습니다. 2위는 ${t.chaser}입니다.`,
    ],
    [
      (t) => `${josa(t.chaser, '을/를')} 따돌린 ${t.club}, ${t.remaining}경기 남기고 ${t.lead}점 앞서`,
      (t) => `${josa(t.club, '은/는')} 승점 ${t.points}점, ${josa(t.chaser, '은/는')} ${t.rivalPoints}점입니다. 선두의 남은 숙제는 다치지 않는 일입니다.`,
    ],
  ]),
  chaser_closing: articles<TitleRaceContext>('trc-a-chs', [
    [
      (t) => `${t.chaser}, 선두 ${t.club} 턱밑까지 왔다… ${t.leadTag}`,
      (t) => `${t.round}R 결과로 선두와 2위의 간격이 좁혀졌습니다. ${josa(t.club, '은/는')} 승점 ${t.points}점, ${josa(t.chaser, '은/는')} ${t.rivalPoints}점입니다.`,
    ],
    [
      (t) => `선두 ${t.club} 흔들린다… ${josa(t.chaser, '과/와')} ${t.leadTag}`,
      (t) => `최근 5경기 ${t.form}. ${josa(t.club, '이/가')} 승점을 흘리는 사이 ${josa(t.chaser, '이/가')} 바짝 따라붙었습니다.`,
    ],
    [
      (t) => `"숨소리가 들린다" ${t.chaser}, 선두 ${t.club} 맹추격`,
      (t) => `${t.chaser}의 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '이/가')} 추격에 앞장섰습니다. 이제 선두와는 ${t.leadTag}입니다.`,
    ],
    [
      (t) => `${t.club}, 이제 한 경기만 삐끗해도 1위가 흔들린다`,
      (t) => `남은 ${t.remaining}경기, 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}. ${t.club} 선수들은 경기가 끝난 뒤 다른 구장 결과부터 물었습니다.`,
    ],
  ]),
  magic_number: articles<TitleRaceContext>('trc-a-mgc', [
    [
      (t) => `[매직넘버 ${t.magic}] ${t.club}, 우승까지 카운트다운`,
      (t) => `${t.round}R 종료 기준 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차. 남은 경기에서 ${josa(t.club, '이/가')} 얻는 승점과 ${josa(t.chaser, '이/가')} 잃는 승점의 합이 ${t.magic}점에 이르면 우승이 확정됩니다.`,
    ],
    [
      (t) => `매직넘버 ${t.magic}, ${t.club} 팬들이 달력을 꺼냈다`,
      (t) => `승점 ${t.points}점의 ${josa(t.club, '이/가')} ${t.remaining}경기를 남겼습니다. 2위 ${josa(t.chaser, '은/는')} 승점 ${t.rivalPoints}점, 매직넘버 ${josa(String(t.magic), '을/를')} 모두 지우면 우승입니다.`,
    ],
    [
      (t) => `${t.remaining}경기 남기고 매직넘버 ${t.magic}… 쫓는 쪽은 ${t.chaser}`,
      (t) => `최근 5경기 ${t.form}. ${josa(t.club, '이/가')} 이기고 ${t.chaser}(승점 ${t.rivalPoints})${pt(t.chaser, '이/가')} 미끄러지면 우승 확정은 그만큼 빨라집니다.`,
    ],
    [
      (t) => `"이제 ${t.magic}점 남았다" ${t.club}, 우승 초읽기`,
      (t) => `선두 ${josa(t.club, '과/와')} 2위 ${t.chaser}의 격차는 ${t.lead}점, 매직넘버는 ${t.magic}입니다. 라커룸 벽에는 남은 경기를 적은 종이가 붙었습니다.`,
    ],
  ]),
  title_clinched: articles<TitleRaceContext>('trc-a-clc', [
    [
      (t) => `[리그 우승 확정] ${t.club}, ${t.clinchTag} 챔피언`,
      (t) => `${josa(t.club, '이/가')} ${t.round}R 결과로 리그 우승을 확정했습니다. 승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차입니다.`,
    ],
    [
      (t) => `${t.club}, ${t.round}R에서 우승 끝냈다… 2위와 ${t.lead}점 차`,
      (t) => `이제 아무도 따라올 수 없습니다. ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '을/를')} 앞세워 모은 승점 ${t.points}점이 트로피로 돌아왔습니다.`,
    ],
    [
      (t) => `"우리가 챔피언" ${t.club}, 승점 ${withRo(t.points)} 리그 제패`,
      (t) => `${t.clinchTag} 우승을 확정했습니다. 팬들은 경기장 밖 도로까지 나와 노래를 불렀습니다.`,
    ],
    [
      (t) => `리그 챔피언 ${t.club}! ${t.chaser} 추격 끝내 뿌리쳤다`,
      (t) => `${t.round}R 종료 기준 승점 ${t.points}점. ${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '은/는')} 동료들 손에 들려 세 번 하늘로 떴습니다.`,
    ],
  ]),
  final_day_title: articles<TitleRaceContext>('trc-a-fdt', [
    [
      (t) => `[최종전] ${t.club}, 마지막 라운드에서 ${t.prevLeader} 제치고 리그 우승!`,
      (t) => `시즌 마지막 날 순위표가 뒤집혔습니다. ${josa(t.club, '이/가')} 승점 ${t.points}점으로 1위에 올랐습니다.`,
    ],
    [
      (t) => `마지막 날 뒤집었다! ${t.club}, 리그 정상`,
      (t) => `최종전 전까지 선두였던 ${josa(t.prevLeader, '을/를')} 마지막 날 넘어섰습니다. 최종 승점은 ${t.points}점입니다.`,
    ],
    [
      (t) => `"끝날 때까지 끝난 게 아니다" ${t.club}, 최종전 역전 우승`,
      (t) => `${josa(t.ourStar, '과/와')} 동료들은 다른 구장 소식을 듣고서야 서로를 끌어안았습니다. ${josa(t.club, '은/는')} 최종 라운드에서 1위로 올라섰습니다.`,
    ],
    [
      (t) => `${t.prevLeader} 팬들 울고 ${t.club} 팬들 웃었다… 마지막 날 바뀐 1위`,
      (t) => `우승 팀은 최종 라운드에서야 정해졌습니다. ${josa(t.club, '은/는')} 승점 ${t.points}점으로 시즌을 마쳤습니다.`,
    ],
  ]),
  final_day_heartbreak: articles<TitleRaceContext>('trc-a-fdh', [
    [
      (t) => `${t.club}, 마지막 라운드에서 ${t.rival}에 1위 내줘… 준우승`,
      (t) => `최종전 전까지 ${josa(t.club, '은/는')} 순위표 맨 위에 있었습니다. ${t.gapLine}`,
    ],
    [
      (t) => `다 잡은 트로피 놓쳤다, ${t.club} 최종 라운드 역전 허용`,
      (t) => `${josa(t.rival, '이/가')} 시즌 마지막 날 1위로 올라섰습니다. ${josa(t.club, '은/는')} 승점 ${t.points}점으로 2위에 머물렀습니다.`,
    ],
    [
      (t) => `시즌 마지막 날 선두 뺏겼다… ${t.club}, 승점 ${t.points}점으로 2위`,
      (t) => `최종 라운드가 끝나고서야 트로피의 주인이 바뀌었습니다. ${t.gapLine}`,
    ],
    [
      (t) => `${t.rival} 역전 우승… ${t.club} 팬들은 자리를 뜨지 못했다`,
      (t) => `마지막 경기 전까지 1위였던 ${josa(t.club, '이/가')} ${t.rival}에 자리를 내줬습니다. 다른 구장 결과가 전해지자 응원석이 조용해졌습니다.`,
    ],
  ]),
};

// ═══════════════════════════════════════════════════════════════════════════
// 5) TITLE RACE COMMUNITY COMMENT VOICE POOLS
// ═══════════════════════════════════════════════════════════════════════════

export type TitleToneGroup = 'preview' | 'up' | 'draw' | 'down' | 'crown' | 'heartbreak';

type TrC = (t: TitleRaceContext) => string;

const TITLE_PREVIEW_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    (t) => bothInReach(t) ? `${t.rival}만 잡으면 우승 반은 먹고 들어간다. 무조건 승리` : `${t.rival} 잡으면 순위표 보는 맛이 달라진다. 무조건 승리`,
    (t) => `큰 경기는 ${t.ourStar} 같은 선수가 해결하는 거다`,
    (t) => `최근 5경기 ${t.form}인데 기세 그대로 가자`,
    () => `승점 6점짜리 경기다. 선수들도 다 알 거다`,
    () => `이번 주 내내 이 경기만 기다렸다`,
    () => `홈이든 원정이든 상관없다 이기기만 하면 된다`,
    (t) => `${t.rival} 상대로 지는 건 상상도 하기 싫다`,
    () => `우승하려면 이런 경기 잡아야 함`,
    (t) => `${t.round}R까지 버텨온 거 이 한 경기로 증명하자`,
    () => `응원가 연습 다시 했다 ㅋㅋ 목 아껴놓는 중`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데 우리 최근 5경기 ${t.rivalForm}. 자신 있냐? ㅋ`,
    (t) => `${josa(t.rivalStar, '이/가')} 이번에도 해결해 줄 거다. 각오해라`,
    () => `이번 맞대결 끝나고 순위표 다시 보자 ㅋ`,
    (t) => t.points >= t.rivalPoints && t.gap <= 2 ? `${t.club} 팬들 순위표 캡처해 둬라. 다음 주엔 바뀌어 있을 테니 ㅋㅋ` : `${t.club} 팬들 주말에 약속 잡아 둬라. 이 경기 보면 속만 상한다 ㅋㅋ`,
    (t) => `솔직히 너희 수비로 ${t.rivalStar} 못 막는다`,
    (t) => bothInReach(t) ? `우승 경쟁은 끝까지 간다 ㅋ 쫄리지?` : `${t.rival} 팬인데 이 경기 하나만 기다렸다 ㅋ 쫄리지?`,
    (t) => `${t.rival} 팬인데 이번엔 우리가 웃는다. 이 댓글 성지 될 예정`,
    () => `너네 게시판 벌써 불안해하는 거 다 보인다 ㅋㅋ`,
    (t) => `${t.rival} 벤치도 이 경기만 준비했을걸? 만만하게 보지 마라`,
    (t) => `${t.club} 상대로 질 생각 1도 없음 ㅎㅎ`,
  ],
  analyst: [
    (t) => `${t.rivalStar}(${t.rivalStarStat}) 못 막으면 답 없음. 수미 한 명은 붙여야 된다`,
    (t) => `최근 5경기 ${t.form} 대 ${t.rivalForm}. 분위기는 숫자에 다 나온다`,
    (t) => t.rank < t.rivalRank ? `비겨도 나쁘지 않은 경기라고 봄. 지는 것만 피하자` : `비기면 저쪽이 웃는다. 후반엔 한 명 더 올려야 됨`,
    (t) => `지금 ${josa(t.rival, '과/와')} ${t.gapTag}. 초반에 먼저 누르는 쪽이 끌고 간다`,
    () => `측면 뒤로 한 번 뚫리면 끝이다. 올라갈 때 눈치 봐야 함`,
    (t) => `${t.ourStar}(${t.ourStarStat})${pt(t.ourStar, '이/가')} 편하게 공 받는 장면이 몇 번 나오느냐가 관건`,
    () => `이런 경기는 코너킥 하나로 갈리는 경우가 많다. 키커 잘 골라라`,
    (t) => `${josa(t.rival, '과/와')} 붙는 날이 순위표 제일 크게 흔들리는 날임`,
    () => `선발 명단부터 궁금하다. 누굴 벤치에 앉힐지 벌써 머리 아픔`,
    () => `60분 넘어가면 벤치 싸움이다`,
  ],
  meme: [
    () => `이번 주말은 약속 다 취소다 ㅋㅋ`,
    () => `심장약, 치킨, 맥주 3종 세트 준비 완료`,
    () => `경기 전날 설레발 치는 사람은 강퇴합니다 ㅋㅋ`,
    (t) => `${t.rival} 팬 친구랑 약속했다. 지는 쪽이 상대 팀 유니폼 입고 출근함 ㅠ`,
    () => `벌써 손에 땀 난다 ㅋㅋㅋ 아직 경기 시작도 안 했는데`,
    () => `이날 게시판 서버 터질 듯 ㅋㅋ`,
    (t) => `${t.rivalStar} 그날만 늦잠 자게 해주세요 제발`,
    () => `이 경기 보고 수명 3년 줄어들 예정`,
    () => `경기 전 단체 기도회 모집합니다 ㅋㅋ`,
    () => `우리 엄마도 이번 경기는 같이 본다고 함 ㅋㅋㅋ`,
  ],
};

const TITLE_UP_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `이제 진짜 우승 경쟁하는 팀 같다`,
    (t) => `${t.hero} 요즘 진짜 왕이다`,
    () => `이 분위기 그대로 끝까지 간다. 트로피 들자`,
    (t) => ifLeft(t, `${t.round}R까지 왔다. 이제 한 경기 한 경기가 결승이다`, `${t.round}R까지 진짜 길었다. 다들 고생했다`),
    () => `선수들 진짜 고맙다. 이런 날 때문에 응원한다`,
    (t) => `승점 ${t.points}점! 숫자만 봐도 배부르다`,
    () => `우승 경쟁 이런 맛에 하는 거지 ㅠㅠ`,
    () => `이런 고비에서 안 미끄러지는 게 제일 무서운 거다`,
    (t) => `${t.ourStar} 없었으면 어쩔 뻔했냐`,
    (t) => ifLeft(t, `남은 ${t.remaining}경기도 이대로만 하자`, `마지막 경기까지 잘 버텼다`),
    () => `오늘부터 행복 회로 풀가동한다 ㅋㅋ`,
    () => `순위표 캡처해서 배경화면 했다`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데 진짜 할 말이 없다…`,
    (t) => `${t.rival} 팬인데 우리 감독 무슨 생각인지 모르겠다 ㅠㅠ`,
    (t) => `${t.rivalStar} 혼자로는 안 되더라`,
    (t) => ifLeft(t, `${t.rival} 팬인데 아직 안 끝났다. 남은 ${t.remaining}경기 누가 먼저 미끄러지나 보자`, `${t.rival} 팬인데 이렇게 끝나네… 할 말이 없다`),
    () => `운으로 오래 못 간다 ㅋ 두고 보자`,
    (t) => `${t.rival} 팬인데 우리 게시판 지금 초상집이다 ㅠ`,
    (t) => `솔직히 ${t.club} 요즘 너무 잘하긴 한다. 인정할 건 인정`,
    (t) => `${t.rival} 팬인데 순위표 보기 싫어서 앱 지웠다`,
    (t) => `${t.rival} 팬인데 오늘 축구 얘기는 안 하련다… 속만 쓰리다`,
    (t) => ifLeft(t, `${t.club} 팬들 너무 좋아하지 마라. 아직 ${t.remaining}경기 남음`, `${t.club} 팬들 오늘 하루는 봐준다`),
    (t) => `${t.rival} 응원하기 쉽지 않네… 그래도 끝까지 본다`,
    (t) => `${t.rival} 팬인데 우리는 이적시장 때 뭐 했냐… 거기서 갈렸다`,
  ],
  analyst: [
    (t) => ifLeft(
      t,
      t.rank === 1 ? `남은 ${t.remaining}경기, 하던 대로만 하면 주도권은 우리 쪽이다` : `남은 ${t.remaining}경기, 위에서 미끄러지는 날 우리가 이겨 놔야 한다`,
      `끝까지 안 무너진 게 제일 컸다`,
    ),
    (t) => `다들 ${t.hero} 얘기만 하는데 옆에서 받쳐주는 애들도 봐야 됨`,
    () => `이기고 있을 때 안 흔들리는 게 우승팀이랑 아닌 팀 차이임`,
    () => `승점 같아지면 득실차로 갈린다. 한 골이라도 더 넣어둬라`,
    () => `주전들 너무 많이 뛰었다. 쉬운 경기에서 좀 빼줘야 함`,
    () => `상위권끼리 붙었을 때 승점 챙기는 팀이 결국 우승함`,
    () => `슬슬 상대가 우리 패턴 읽을 때 됐음. 포메이션 한 번 바꿔도 좋다`,
    (t) => `${t.ourStar} 다치면 답이 없다. 관리 잘해야 됨`,
    () => `선수들끼리 말 많이 하는 게 화면으로도 보임. 이런 게 쌓인다`,
    () => `상위권 팀들 지금 다 우리 경기 찾아보고 있을 듯`,
    () => `서로 한 발씩 더 뛰어주니까 이기는 거임`,
    (t) => `최근 5경기 ${t.form}. 안 꺾이는 게 제일 무섭다`,
  ],
  meme: [
    () => `기분 좋아서 방 청소까지 했다 ㅋㅋㅋ`,
    (t) => `${t.rival} 팬들 단체로 잠수 ㅋㅋㅋ`,
    () => `순위표 새로고침만 50번 함 ㅋㅋ 볼 때마다 기분 좋음`,
    (t) => `${t.hero} 오늘부로 우리 동네 이장님 추대`,
    () => `행복해서 잠이 안 온다 ㅋㅋ 내일 출근 어떡하냐`,
    () => `설레발 아님. 그냥 기분이 좋을 뿐임 ㅋㅋ`,
    () => `우승 짤 미리 저장해 둔 사람 손 ㅋㅋㅋ`,
    () => `밥 두 그릇 먹었다 ㅋㅋ 입맛이 돈다`,
    (t) => `${t.rival} 팬 친구한테 카톡 보냈는데 읽씹당함 ㅋㅋㅋ`,
    () => `월요일이 기다려지긴 처음이다`,
    () => `게시판 분위기 너무 좋아서 무섭다 ㅋㅋ 액땜하자`,
    () => `순위표 액자 맞추러 간다 ㅋㅋㅋ`,
  ],
};

/** After a drawn six-pointer: nobody won, so neither the winning nor the losing lines fit. */
const TITLE_DRAW_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `이겼어야 되는 경긴데… 그래도 안 진 게 어디냐`,
    () => `1점이라도 챙겼다. 집에 오면서 계속 이 말만 함`,
    () => `막판에 한 골만 더 들어갔으면 ㅠㅠ`,
    (t) => `${t.hero} 뛰는 거 보고 뭐라 못 하겠더라`,
    (t) => `${t.rival} 상대로 안 밀린 건 칭찬해주자`,
    (t) => `승점 ${t.points}점. 계산기만 몇 번을 두드리는지 모르겠다`,
    () => `집에 가는 길이 제일 애매한 스코어다`,
    () => `끝나고 박수는 쳤는데 손이 무겁더라`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데 우리도 아쉽다. 오늘은 서로 조용히 가자`,
    (t) => `${t.club} 오늘 살았네 ㅋ 봐준 거다`,
    (t) => `${t.rival} 팬인데 우리 ${t.rivalStar} 한 번만 더 잡았으면 끝났다`,
    () => `비기고 좋아하는 거 보니 급하긴 급했나 봐 ㅋㅋ`,
    () => `솔직히 둘 다 지기 싫어서 벌벌 떨던데`,
    () => `우리끼리 비기면 제일 좋은 건 다른 팀이지 뭐`,
    (t) => `${t.rival} 팬인데 난 이 결과 우리가 이득이라고 봄 ㅎㅎ`,
    (t) => `다음엔 ${t.club} 그냥 안 보낸다`,
  ],
  analyst: [
    () => `1점이 작아 보여도 맞대결에서 잃은 건 아니니까 괜찮다`,
    (t) => `${t.score}. 서로 하고 싶은 걸 절반씩만 했다고 봄`,
    () => `맞대결이 비기면 결국 다른 경기 승점이 순위를 정한다`,
    (t) => `다들 ${t.rivalStar} 얘기만 했는데 경기는 열한 명이 하는 거더라`,
    () => `비기고 나면 놓친 공 하나하나가 다 아까워 보임`,
    (t) => `비겼으니 ${josa(t.rival, '과/와')} 격차는 그대로. ${t.gapTag}`,
    () => `안 지는 운영으로는 나쁘지 않았음. 이기는 운영은 아니었고`,
    () => `끝나고 양쪽 벤치 표정이 똑같더라`,
  ],
  meme: [
    () => `이긴 것도 진 것도 아니라서 표정을 못 정하겠음`,
    (t) => `${t.rival} 팬 친구랑 동시에 한숨 쉼 ㅋㅋ`,
    () => `시켜 둔 치킨이 축하용인지 위로용인지 아직 못 정함`,
    () => `90분 소리 지르고 남은 건 1점과 쉰 목`,
    () => `비긴다고 맞힌 우리 아빠 하루 종일 자랑 중`,
    () => `미지근한 맥주 같은 경기였다`,
    () => `승점 1점 소중하게 포장해 왔습니다`,
    () => `게시판도 애매하게 조용하네 ㅋㅋ`,
  ],
};

const TITLE_DOWN_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    (t) => ifLeft(t, `아직 안 끝났다. 고개 들어라`, `한 시즌 고생했다. 고개 들어라`),
    (t) => ifLeft(t, `오늘은 아프지만 다음 경기에서 바로 갚자`, `마지막 경기가 이래서 더 아프다`),
    () => `우승 경쟁 원래 이렇게 피 말리는 거다. 버티자`,
    (t) => `${t.ourStar} 믿는다. 이대로 끝날 선수 아님`,
    (t) => ifLeft(t, `흔들리지 말자. 시즌은 끝까지 가봐야 안다`, `여기까지 온 것만 해도 고맙다`),
    () => `욕할 시간에 응원 한 번 더 하자`,
    () => `선수들 표정 보니까 나보다 더 분한 것 같더라`,
    () => `선수들도 제일 속상할 거다. 박수 쳐주자`,
    (t) => ifLeft(t, `다음 경기 무조건 이겨서 분위기 바꾸자`, `그래도 끝까지 자리 지킨 팬들 고생했다`),
    (t) => `그래도 ${t.round}R까지 우승 경쟁하고 있는 게 어디냐`,
  ],
  rival: [
    (t) => ifLeft(
      t,
      (t.rivalTopGap ?? Infinity) <= TITLE_REACH ? `${t.rival} 팬입니다 ㅋㅋ 이제 진짜 우승 경쟁 시작이다` : `${t.rival} 팬입니다 ㅋㅋ 오늘은 저희가 웃습니다`,
      `${t.rival} 팬입니다 ㅋㅋ 마지막 날 잘 먹고 갑니다`,
    ),
    (t) => `${t.club} 팬들 설레발 치던 거 어디 갔냐 ㅋㅋ`,
    (t) => `${t.rival} 팬인데 우리 ${t.rivalStar} 보고 좀 배워라 ㅋ`,
    () => `거품 빠지는 소리 들린다~ ㅋㅋㅋ`,
    (t) => t.gap <= 3 ? `순위표 다시 봐라. ${t.rival} 숨소리 들리지? ㅋㅋ` : `${t.rival} 팬인데 순위표는 매주 바뀐다 ㅋㅋ 방심하지 마라`,
    () => `우승은 꾸준한 팀이 하는 거다 ㅎㅎ`,
    (t) => `${t.club} 최근 5경기 ${t.form} 실화냐 ㅋㅋ`,
    (t) => `${t.rival} 팬인데 이제 좀 쫄리지? ㅋㅋ`,
    () => `너네 게시판 구경 왔다 ㅋㅋ 왜 이렇게 조용해`,
    () => `벌써 트로피 닦던 사람들 걸레 내려놔라 ㅋ`,
  ],
  analyst: [
    (t) => `최근 5경기 ${t.form}. 지친 게 성적으로 나온다. 좀 쉬게 해줘라`,
    () => `이런 데서 승점 흘리는 게 제일 뼈아픔`,
    () => `맞대결에서 지면 다음에 만날 때까지 계속 생각난다`,
    (t) => `공이 ${t.ourStar} 쪽으로만 간다. 거기 막히면 답이 없음`,
    () => `한 번 흐름이 넘어가면 되찾는 데 너무 오래 걸린다`,
    (t) => `상대한텐 ${t.rivalStar}(${t.rivalStarStat})${pt(t.rivalStar, '이/가')} 있고 우리한텐 없다는 게 차이`,
    (t) => ifLeft(t, `지금 ${josa(t.rival, '과/와')} ${t.gapTag}. 이제부턴 약팀 상대로 안 흘리는 싸움이다`, `결국 ${josa(t.rival, '과/와')} ${t.gapTag}. 중간에 흘린 경기들이 떠오른다`),
    () => `코너킥 줄 때마다 불안한 거 나만 그러냐`,
    () => `상대가 우리보다 준비를 더 해 온 느낌이었음`,
    () => `다들 몸이 굳었더라. 부담이 큰 건 알겠는데`,
  ],
  meme: [
    () => `밥 먹다가 숟가락 내려놨다 ㅠ`,
    () => `순위표 새로고침 100번 했는데 안 바뀜 ㅋㅋ ㅠㅠ`,
    () => `어제 쓴 설레발 글 지우러 왔습니다`,
    (t) => ifLeft(t, `그래 아직 안 끝났어… 근데 왜 눈물이 나냐`, `그래 다 끝났어… 근데 왜 눈물이 나냐`),
    (t) => `${t.rival} 팬 친구한테 카톡 폭탄 맞는 중 ㅠㅠ`,
    () => `오늘 밤 게시판 평화롭기는 글렀다 ㅋㅋ`,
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
    (t) => `승점 ${t.points}점. 이 숫자 액자로 만든다`,
    () => `눈물 나서 화면이 안 보인다`,
  ],
  rival: [
    (t) => `${t.rival} 팬인데… 축하한다. 올 시즌은 너네가 더 강했다`,
    (t) => (t.isLastSeason ? `축하는 하는데 박수는 한 손으로 친다 ㅋ` : `내년엔 ${josa(t.rival, '이/가')} 뺏어온다 기다려라`),
    (t) => `인정하기 싫은데 ${t.club} 우승 자격 있다`,
    (t) => `${t.rival} 보드진은 이걸 보고도 가만히 있냐`,
    () => `우승 축하는 해줌. 근데 너무 시끄럽게 굴지는 마라 ㅋ`,
    (t) => `${t.rival} 팬인데 오늘은 순위표 안 본다…`,
  ],
  analyst: [
    () => `질 경기 비기고 비길 경기 이긴 게 결국 우승이다`,
    (t) => `${t.ourStar}(${t.ourStarStat}) 빼고는 이 우승 얘기 못 한다`,
    (t) => `승점 ${t.points}점. 한두 경기 반짝해서는 못 따는 점수임`,
    () => `고비 때마다 안 무너진 게 제일 컸다`,
    () => `벤치까지 다 같이 딴 트로피다`,
    (t) => (t.isLastSeason ? `이 선수들 이름, 등번호 순서대로 다 외울 수 있다` : `이제 관심은 하나. 이 선수들 다 지킬 수 있냐`),
  ],
  meme: [
    () => `오늘 동네 치킨집 매출 우리가 다 올림 ㅋㅋ`,
    () => `우승 짤 저장하느라 폰 용량 꽉 참`,
    () => `진열장 유리 닦고 왔습니다 ㅋㅋㅋ`,
    (t) => `${t.rival} 팬 친구 오늘 연락 두절 ㅋㅋ`,
    () => `내일 출근 못 함 사유: 리그 우승`,
    () => `우승 확정 장면만 스무 번 봤다`,
  ],
};

const TITLE_HEARTBREAK_LINES: Record<StoryCommentVoice, readonly TrC[]> = {
  diehard: [
    () => `한 시즌 내내 고생했다… 너무 아프다`,
    () => `준우승도 대단한 거다. 고개 들어라`,
    () => `이 아픔 잊지 말자. 진짜로`,
    (t) => `${t.ourStar} 고개 숙인 거 보고 같이 울었다`,
    () => `마지막 한 경기가 너무 잔인했다`,
    () => `그래도 끝까지 응원한 거 후회 안 한다`,
  ],
  rival: [
    (t) => `${t.rival} 팬입니다. 마지막에 웃는 팀이 진짜다 ㅋㅋ`,
    () => `트로피는 끝까지 버틴 팀 거다 ㅎㅎ`,
    (t) => `${t.club} 팬들 위로는 해줄게… 근데 우승은 우리 거 ㅋ`,
    () => `최종전 역전 맛 진짜 끝내준다 ㅋㅋㅋ`,
    () => `막판에 1위 내주는 기분 어떠냐 ㅋ`,
    () => `트로피 사진 보내줄까? ㅎㅎ`,
  ],
  analyst: [
    () => `마지막 날 부담을 누가 이겨내느냐였다`,
    () => `막판에 흘린 승점이 그대로 순위가 됐다`,
    () => `승점 1점, 골 하나가 이렇게 무섭다`,
    () => `막판 갈수록 뛸 선수가 모자랐다`,
    () => `준우승도 나쁜 시즌은 아니다. 뭐가 모자란지는 확실해졌고`,
    () => `우승은 결국 마지막 몇 경기에서 정해진다`,
  ],
  meme: [
    () => `오늘은 아무 말도 하지 마라… 그냥 자러 간다`,
    () => `시즌 마지막 날 이게 무슨 일이냐 ㅠㅠ`,
    () => `순위표 보기 싫어서 폰 껐다`,
    () => `라면 물 올려놓고 냄비 태웠다`,
    () => `달력에서 오늘 날짜 찢어버림`,
    () => `괜찮아… 2위도… 아니 안 괜찮아 ㅠㅠ`,
  ],
};

export const TITLE_COMMENT_POOLS: Record<
  TitleToneGroup,
  Record<StoryCommentVoice, readonly StoryCommentTemplate<TitleRaceContext>[]>
> = {
  preview: buildVoicePools('trc-c-prev', TITLE_PREVIEW_LINES),
  up: buildVoicePools('trc-c-up', TITLE_UP_LINES),
  draw: buildVoicePools('trc-c-draw', TITLE_DRAW_LINES),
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

/** Speak of the match against that rival: not under a story about the table */
export const TITLE_HEAD_TO_HEAD_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'trc-c-up-rival-3',
  'trc-c-down-analyst-3',
  'trc-c-down-analyst-6',
]);

/** Says the rival has a scorer and we have none: used only when he really has more league goals than our best man. */
export const TITLE_RIVAL_SCORER_TEMPLATE_IDS: ReadonlySet<string> = new Set(['trc-c-down-analyst-6']);

/** The final is the last match of the cup won or lost: no fixture falls away, no early exit. */
export const CUP_NOT_FINAL_TEMPLATE_IDS: ReadonlySet<string> = new Set(['cup-c-down-analyst-8', 'cup-p-down-6']);

/** v12.91.0: blames a loose watch on the opponent's star: used only when he scored or set one up. */
export const OPP_STAR_SHONE_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'cup-c-down-analyst-3',
  'cup-p-down-3',
  'trc-p-sixdn-3',
]);

/** v12.91.0: says the opponent's star was shut out: used only when he played and did neither. */
export const OPP_STAR_QUIET_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'cup-c-up-rival-3',
  'cup-c-up-analyst-5',
  'cup-p-up-3',
  'cup-p-up-5',
]);

/** v12.91.0: nails bitten to the end belong to a one-goal win. */
export const CLOSE_WIN_TEMPLATE_IDS: ReadonlySet<string> = new Set(['trc-p-sixup-4']);

/** "Packed early" is a last-16 or quarter-final story, never a semi-final one. */
export const CUP_EARLY_EXIT_TEMPLATE_IDS: ReadonlySet<string> = new Set(['cup-a-gkv-2']);

export const TITLE_KIND_TONE: Record<TitleStoryKind, TitleToneGroup> = {
  six_preview: 'preview',
  six_win: 'up',
  six_draw: 'draw',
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
      title: (t) => `${t.rival}전 ${t.score}!! 순위표 보러 가자 ㅋㅋㅋ`,
      body: (t) => `${t.hero} 업고 다녀야 된다. 승점 6점짜리 경기 잡고 우리 ${t.rank}위(승점 ${t.points}). ${t.rival} 팬들 표정 궁금하네 ㅋㅋ`,
      comments: (t) => [
        { text: `오늘 같은 날 때문에 축구 본다 ㅠㅠ` },
        { text: `${t.rival} 게시판 지금 난리 났더라 ㅋㅋ` },
        { text: `ㄴ 구경은 가되 댓글은 달지 말자 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-2',
      boardTag: '개념글',
      title: (t) => `[분석] ${t.rival}전, 이런 경기는 어떻게 이겼나`,
      body: (t) =>
        `큰 경기라고 서두르지 않은 게 제일 컸고 ${josa(t.hero, '이/가')} 필요할 때 해줬다. 최근 5경기로는 우리 ${t.form}, 저쪽 ${t.rivalForm}`,
      comments: () => [
        { text: `오늘은 진짜 집중력에서 이겼음` },
        { text: `다음 빅매치도 이렇게만 하자` },
        { text: `ㄴ 똑같이 나가면 읽힌다. 조금은 바꾸고`, isReply: true },
      ],
  },
  {
    id: 'trc-p-sixup-3',
    boardTag: '갈드컵',
    title: (t) => ifLeft(t, `${t.rival} 잡은 지금 ${t.club} 우승 확률 몇 %라고 봄?`, `${t.rival} 잡고 끝낸 시즌, 몇 점 줄래?`),
    body: (t) => ifLeft(t, `남은 ${t.remaining}경기, ${t.rank}위에 승점 ${t.points}점. ${t.rank === 1 ? '난 반은 넘는다고 본다' : '난 셋 중 하나는 된다고 본다'}`, `최종 ${t.rank}위에 승점 ${t.points}점. 난 10점 만점에 8점 준다`),
    comments: (t) => [
      { text: ifLeft(t, t.rank === 1 ? `70%. 오늘처럼만 하면 충분함` : `40%. 위에서 한 번만 미끄러져 주면 된다`, `9점. 마지막을 이기고 끝냈잖아`) },
      { text: `${t.rival} 팬인데 너무 후하다 ㅋ` },
      { text: `ㄴ 정신승리 잘 보고 갑니다 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-4',
      boardTag: '경기후기',
      title: (t) => `${t.rival}전 ${t.score} 후기, 아직도 심장 뛴다`,
      body: (t) => `손톱 다 물어뜯으면서 봤다. ${t.hero}(평점 ${t.heroRating}) 없었으면 어쩔 뻔했냐. 이런 경기 잡아야 우승한다`,
      comments: () => [
        { text: `나도 아직 진정이 안 됨 ㅋㅋㅋ` },
        { text: `옆집에서 무슨 일 있냐고 물어봄` },
        { text: `ㄴ 뭐라고 했냐 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-5',
      boardTag: '속보',
      title: (t) => `${t.rival} 게시판 상황.txt (${t.score})`,
      body: (t) => `"감독 전술 왜 저래" "${t.rivalStar} 혼자 축구함" "이적시장 때 뭐 했냐" ㅋㅋ 새 글이 초 단위로 올라오는 중`,
      comments: () => [
        { text: `팝콘 어디 뒀더라 ㅋㅋㅋ` },
        { text: `너무 놀리면 업보 온다 적당히 하자` },
        { text: `ㄴ ㄹㅇ 다음 맞대결 때 돌려받음 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixup-6',
      boardTag: '실시간',
      title: (t) => `${t.round}R ${t.rival}전 = 올 시즌 최고 경기 인정?`,
      body: (t) => `${withRo(t.score)} 이긴 것도 이긴 건데, 우승 다투는 팀 상대로 이렇게 당당하게 할 줄은 몰랐다`,
      comments: () => [
        { text: `인정. 풀경기로 한 번 더 본다` },
        { text: `최고는 우승 확정하는 경기지` },
        { text: `ㄴ 그럼 그날 다시 투표하자 ㅋㅋ`, isReply: true },
      ],
    },
  ],
  six_down: [
    {
      id: 'trc-p-sixdn-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => ifLeft(t, `${t.rival}한테 ${t.score}… 우승 경쟁 이제 어떻게 되냐`, `${t.rival}한테 ${t.score}… 시즌이 이렇게 끝나네`),
      body: (t) => `승점 6점짜리 경기 내줬다. 우리 ${t.rank}위(승점 ${t.points}). 순위표 켰다 껐다 하는 중`,
      comments: (t) => [
        { text: `오늘은 순위표 보지 마라` },
        { text: `오늘은 진짜 아프다… 잠 안 올 듯` },
        { text: ifLeft(t, `ㄴ 다음 경기 이기면 또 웃으면서 볼 거다`, `ㄴ 푹 자고 일어나서 얘기하자`), isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-2',
      boardTag: '갈드컵',
      title: (t) => `${t.rival}전 패배 감독 탓 vs 선수 탓 (${t.score})`,
      body: () => `뛴 건 선수, 명단 짠 건 감독. 너네는 몇 대 몇이라고 봄?`,
      comments: () => [
        { text: `감독 6 선수 4. 안 풀릴 때 바꾸는 게 없었음` },
        { text: `오늘은 상대가 더 잘했다 깔끔하게 인정하자` },
        { text: `ㄴ ㅇㅈ 억지로 탓할 필요 없음`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-3',
      boardTag: '개념글',
      title: (t) => `[분석] ${t.rival}전에서 놓친 것 세 가지`,
      body: (t) =>
        `1. ${t.rivalStar} 견제가 느슨했다 2. 급해지니까 라인이 확 올라갔다 3. 벤치를 늦게 봤다. 최근 5경기 ${t.form}`,
      comments: () => [
        { text: `1번 ㄹㅇ 거기서 계속 불안했음` },
        { text: `감독도 이거 봤으면` },
        { text: `ㄴ 상대가 우리 패턴 다 읽고 나온 것도 넣어줘`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-4',
      boardTag: '경기후기',
      title: (t) => `${t.rival}전 보고 멘탈 나감… ${t.score}`,
      body: (t) => ifLeft(t, `${josa(t.hero, '이/가')} 혼자 애쓰는 거 보기 미안했다. 남은 ${t.remaining}경기 다 이기면 된다고 우기는 중`, `${josa(t.hero, '이/가')} 혼자 애쓰는 거 보기 미안했다. 이게 시즌 마지막 경기라니`),
      comments: () => [
        { text: `나도 멘탈 탈탈 털림 ㅠ` },
        { text: `우승 경쟁은 원래 이렇게 피 말린다` },
        { text: `ㄴ 피가 남아나질 않는다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-5',
      boardTag: '속보',
      title: (t) => `${t.rival} 게시판 구경 갔다가 기분만 버리고 옴`,
      body: (t) => `${t.score} 하나로 벌써 우승한 줄 안다. 참고로 순위표는 ${t.club} ${t.rank}위, ${t.rival} ${t.rivalRank}위`,
      comments: () => [
        { text: `설레발은 저쪽이 더 심하네 ㅋㅋ` },
        { text: `이긴 팀 게시판은 가는 거 아니다` },
        { text: `ㄴ 이걸 매번 까먹음`, isReply: true },
      ],
    },
    {
      id: 'trc-p-sixdn-6',
      boardTag: '실시간',
      title: (t) => ifLeft(t, `${t.rival}한테 졌다고 우승 포기하는 사람들 나와라`, `${t.rival}한테 진 걸로 한 시즌 다 까는 사람들 나와라`),
      body: (t) => ifLeft(t, `아직 ${t.remaining}경기 남았다. 승점 ${t.points}점이면 충분히 싸울 만하다`, `승점 ${t.points}점이면 할 만큼 했다. 오늘 하루로 다 지우진 말자`),
      comments: () => [
        { text: `맞말. 근데 오늘은 좀 까자` },
        { text: `오늘 경기력은 욕먹을 만했음` },
        { text: `ㄴ 욕은 하되 응원은 끊지 말자`, isReply: true },
      ],
    },
  ],
  lead: [
    {
      id: 'trc-p-lead-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.round}R 순위표 맨 위 ${t.club} ㅋㅋㅋ 박제한다`,
      body: (t) => `승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}. 이 자리 끝까지 지키자`,
      comments: () => [
        { text: `엄마한테도 보내드렸다 ㅋㅋ` },
        { text: `설레발 금지!` },
        { text: `ㄴ 캡처는 설레발 아님 기록임 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-2',
      boardTag: '개념글',
      title: (t) => ifLeft(t, `[정리] ${t.club} 우승 계산해 봄 (남은 ${t.remaining}경기)`, `[정리] ${t.club} 이번 시즌 숫자로 보기`),
      body: (t) =>
        ifLeft(
          t,
          `승점 ${t.points}점, 2위 ${t.chaser} ${t.rivalPoints}점. ${t.lead > 0 ? '다른 팀 결과 볼 필요 없이 우리만 이기면 되는 자리다' : '승점이 같아서 한 골이 아쉬운 자리다'}. ${t.ourStar} 다치지만 마라`,
          `승점 ${t.points}점, 2위 ${t.chaser} ${t.rivalPoints}점. 끝까지 자리를 지켰다. ${t.ourStar} 진짜 고생했다`,
        ),
      comments: (t) => [
        { text: t.lead > 0 ? `남의 경기 안 봐도 되는 게 제일 좋다` : `이제 이길 때 한 골씩 더 넣어라` },
        { text: `부상만 안 터지면 된다 제발` },
        { text: `ㄴ 쉬운 경기에서 주전 좀 빼주자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-3',
      boardTag: '갈드컵',
      title: (t) => `솔직히 지금 ${t.club} 잡을 팀 있냐? (${t.round}R 선두)`,
      body: (t) => `최근 5경기 ${t.form}. 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}. 우승 후보 1순위 반박 받는다`,
      comments: (t) => [
        { text: `${t.chaser} 팬인데 아직 모른다 ㅋ` },
        { text: `ㄴ 순위표 보고 와라 ㅋㅋ`, isReply: true },
        { text: `설레발은 접고 다음 경기 집중하자` },
      ],
    },
    {
      id: 'trc-p-lead-4',
      boardTag: '속보',
      title: (t) => `${t.chaser} 게시판 분위기 보고 옴 (선두 ${josa(t.club, '과/와')} ${t.leadTag})`,
      body: (t) => `"아직 안 끝났다"는 글이 제일 위에 있고 댓글은 싸우는 중 ㅋㅋ ${t.round}R 순위표 올린 사람은 욕먹고 지웠더라`,
      comments: () => [
        { text: `우리도 저랬던 적 있어서 안 웃기… 아니 웃기다 ㅋㅋ` },
        { text: `괜히 가서 자극하지 마라` },
        { text: `ㄴ 눈팅만 했음`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-5',
      boardTag: '경기후기',
      title: (t) => `선두 ${t.club}, 우승 예감 온 사람?`,
      body: (t) => `${t.ourStar} 요즘 하는 거 보고 확신 들었다. 승점 ${t.points}점, 이대로 가면 된다`,
      comments: () => [
        { text: `나는 개막전부터 왔다 ㅋㅋ` },
        { text: `예감은 예감일 뿐이다 조용히 하자` },
        { text: `ㄴ 그래도 기분은 좋잖아 ㅋㅋ`, isReply: true },
      ],
    },
    {
      id: 'trc-p-lead-6',
      boardTag: '실시간',
      title: (t) => `설레발 아니고 ${t.club} 우승 확률 진지하게 얘기해 보자`,
      body: (t) => ifLeft(t, `2위와 ${t.leadTag}, 남은 ${t.remaining}경기. 난 부상이 제일 무섭다. 너네는?`, `2위와 ${t.leadTag}. 여기까지 올 줄 알았던 사람 있냐?`),
      comments: () => [
        { text: `안 다치면 80%, 다치면 말 안 한다` },
        { text: `상대들이 우리 전술 읽기 시작한 게 걸림` },
        { text: `ㄴ 포메이션 한 번 바꾸면 됨`, isReply: true },
      ],
    },
  ],
  crown: [
    {
      id: 'trc-p-crown-1',
      boardTag: '속보',
      hotWeight: 2,
      title: (t) => `${t.club} 리그 우승!!!!! 다들 모여라`,
      body: (t) => `승점 ${t.points}점, ${t.clinchTag} 우승 확정. 손 떨려서 오타 고치는 중 ㅠㅠ`,
      comments: () => [
        { text: `우리가 챔피언이다!!!` },
        { text: `울면서 글 쓰는 중 ㅠㅠ` },
        { text: `ㄴ 나도 ㅠㅠ 오늘은 다 같이 울자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-crown-2',
      boardTag: '개념글',
      title: (t) => `[정리] ${t.club} 우승 시즌 숫자 모음`,
      body: (t) => `승점 ${t.points}점, 2위 ${josa(t.chaser, '과/와')} ${t.lead}점 차, ${t.ourStar} ${t.ourStarStat}. 더 넣을 거 있으면 댓글로`,
      comments: (t) => [
        { text: `${t.ourStar} 올해의 선수 안 주면 항의하러 간다` },
        { text: `내가 경기장 간 횟수도 넣어줘 ㅋㅋ` },
        { text: `ㄴ 갈 때마다 졌잖아`, isReply: true },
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
      title: (t) =>
        t.isLastSeason ? `${t.club} 이번 우승, 10년 뒤에도 얘기할까` : `${t.club} 이번 우승, 왕조의 시작이냐 반짝이냐`,
      body: (t) =>
        t.isLastSeason
          ? `나는 한다고 본다. ${t.ourStar} 뛰던 시즌이라고 하면 다 알아들을 거다. 반박 환영`
          : `${t.ourStar}만 안 팔면 왕조 간다고 본다. 반박 환영`,
      comments: (t) => [
        { text: t.isLastSeason ? `당연히 한다. 반박하면 ${t.ourStar} 팬 아님` : `왕조 간다. 반박하면 ${t.ourStar} 팬 아님` },
        { text: t.isLastSeason ? `이 시즌 유니폼은 빨지도 않을 거다` : `이적시장에서 누굴 지키느냐가 관건` },
        { text: t.isLastSeason ? `ㄴ 그건 좀 빨아라` : `ㄴ 재계약부터 챙기자`, isReply: true },
      ],
    },
  ],
  slip: [
    {
      id: 'trc-p-slip-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: (t) => `${t.round}R 순위표 보고 식은땀 난 사람`,
      body: (t) => `선두는 지켰는데 ${josa(t.chaser, '과/와')} ${t.leadTag}. 바로 뒤에서 숨소리가 들린다`,
      comments: () => [
        { text: `나 ㅠㅠ 점심 먹다 체했다` },
        { text: `아직 1위다 쫄지 말자` },
        { text: `ㄴ 쫄은 거 아니다. 손만 떨린다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-2',
      boardTag: '갈드컵',
      title: (t) => `이 페이스면 ${t.chaser}한테 역전당하는 거 아니냐`,
      body: (t) => `최근 5경기 ${t.form}. 이대로면 진짜 뒤집힌다. 뭐라도 바꿔야 할 때 아님?`,
      comments: () => [
        { text: `너무 비관적이다 아직 선두다` },
        { text: `애들 지친 건 맞음. 좀 쉬게 해주자` },
        { text: `ㄴ 쉬고 오면 다시 뛴다. 겁부터 먹지 말자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-3',
      boardTag: '개념글',
      title: (t) => `[정리] 선두 ${t.club}, 왜 따라잡히고 있나`,
      body: (t) => `우리 ${t.points}점, ${t.chaser} ${t.rivalPoints}점. 쫓기는 쪽이 원래 더 불편하다. 벤치도 써가면서 한 경기씩 가보자`,
      comments: () => [
        { text: `감독님 이거 보세요` },
        { text: `쉬게 하는 게 제일 급함` },
        { text: `ㄴ 벤치에 앉은 애들 얼굴 까먹겠다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-4',
      boardTag: '속보',
      title: (t) => `${t.chaser} 게시판 벌써 "이제 우리 차례"라고 함 (${t.leadTag})`,
      body: (t) => `${t.round}R 끝나고 구경 갔는데 우승 티셔츠 디자인 고르고 있더라. 아직 1위는 ${t.club}인데`,
      comments: () => [
        { text: `김칫국 사발로 마시네 ㅋㅋ` },
        { text: `근데 진짜 긴장해야 되는 건 맞음` },
        { text: `ㄴ 티셔츠 디자인은 괜찮더라…`, isReply: true },
      ],
    },
    {
      id: 'trc-p-slip-5',
      boardTag: '실시간',
      title: () => `선두 팀 팬인데 왜 이렇게 불안하냐 ㅋㅋ ㅠ`,
      body: (t) => `1위인데 마음이 편하지가 않다. ${josa(t.chaser, '과/와')} ${t.leadTag}, 남은 ${t.remaining}경기 버틸 수 있겠지?`,
      comments: () => [
        { text: `버틸 수 있다. 믿자` },
        { text: `2위일 땐 2위라서 불안했잖아 ㅋㅋ` },
        { text: `ㄴ 그건 그렇네`, isReply: true },
      ],
    },
  ],
  heartbreak: [
    {
      id: 'trc-p-hb-1',
      boardTag: '실시간',
      hotWeight: 2,
      title: () => `최종전 보고 아직도 손이 떨린다… 준우승이라니`,
      body: (t) => `마지막 날 ${t.rival}에 1위를 내줬다. 우승 티셔츠 미리 산 거 어떡하냐`,
      comments: () => [
        { text: `오늘은 아무 말도 하지 말자… ㅠㅠ` },
        { text: `준우승도 잘한 거다. 고개 들자` },
        { text: `ㄴ 티셔츠는 잠옷으로 입자`, isReply: true },
      ],
    },
    {
      id: 'trc-p-hb-2',
      boardTag: '개념글',
      title: (t) => `[정리] ${t.club} 준우승, 뭐가 모자랐나`,
      body: (t) => `최종 승점 ${t.points}점, 막판 5경기 ${t.form}. 결국 어딘가에서 흘린 한두 점이다. 벤치가 조금만 더 두꺼웠으면 어땠을까`,
      comments: () => [
        { text: `벤치 얘기 ㄹㅇ 막판에 뛸 사람이 없었음` },
        { text: `비긴 경기 하나하나 다 생각난다` },
        { text: `ㄴ 생각하지 마라 잠 못 잔다`, isReply: true },
      ],
    },
    {
      id: 'trc-p-hb-3',
      boardTag: '갈드컵',
      title: (t) => `${t.rival} 역전 우승, 실력이냐 운이냐`,
      body: () => `마지막 날 웃은 건 저쪽이다. 인정할 건 인정하자. 근데 너무 아프다`,
      comments: (t) => [
        { text: `${t.rival} 팬인데 실력이다 ㅋ` },
        { text: `ㄴ 오늘은 그냥 지나가라 제발 ㅠ`, isReply: true },
        { text: `순위표 캡처 안 하고 그냥 닫았다` },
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
