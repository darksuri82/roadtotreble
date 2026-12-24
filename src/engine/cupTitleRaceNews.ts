import {
  CUP_ARTICLE_TEMPLATES,
  CUP_COMMENT_POOLS,
  CLOSE_WIN_TEMPLATE_IDS,
  CUP_EARLY_EXIT_TEMPLATE_IDS,
  CUP_KIND_TONE,
  CUP_NOT_FINAL_TEMPLATE_IDS,
  CUP_POST_TEMPLATES,
  LONG_LIVED_TEMPLATE_ID_PREFIXES,
  STORY_COMMENT_VOICES,
  TITLE_ARTICLE_TEMPLATES,
  TITLE_COMMENT_POOLS,
  OPP_STAR_QUIET_TEMPLATE_IDS,
  OPP_STAR_SHONE_TEMPLATE_IDS,
  TITLE_HEAD_TO_HEAD_TEMPLATE_IDS,
  TITLE_HOT_FORM_TEMPLATE_IDS,
  TITLE_KIND_POST_FAMILY,
  TITLE_KIND_TONE,
  TITLE_POST_TEMPLATES,
  TITLE_RIVAL_SCORER_TEMPLATE_IDS,
  TITLE_SLUMP_ONLY_TEMPLATE_IDS,
  type CupStoryContext,
  type CupStoryKind,
  type StoryArticleTemplate,
  type StoryCommentTemplate,
  type StoryCommentVoice,
  type StoryPostTemplate,
  type TitleRaceContext,
  type TitleStoryKind,
} from '../data/cupTitleRaceTemplates';
import { COMMUNITY_HANDLES, josa } from '../data/newsTemplates';
import type { CupMatchNode, CupStageId, DomesticCupState } from '../types/cup';
import type {
  CommunityBoardPost,
  NewsCommunityComment,
  NewsHeroVisualMeta,
  SeasonNewsFeedState,
  SeasonNewsItem,
} from '../types/dynasty';
import type {
  Club,
  Fixture,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player } from '../types/player';
import { USER_CLUB_ID } from './matchEngine';
import { isOwnGoal, readMeeting } from './rivalryEngine';
import { extractClubStintAsSeasonStats } from './standingsEngine';
import { getFixtureScore } from '../utils/fixtureScore';
import { resolveMatchVenue } from '../utils/matchVenue';

/**
 * v11.3.0 — Domestic cup stage coverage & title-race (six-pointer) storytelling.
 *
 * - Title-race stories are built per league round inside `generateRoundNewsFeed`.
 * - Cup stories are appended by `generateCupStageNewsFeed` whenever a cup stage is
 *   resolved (or about to be played), using durable `cov:` markers in `usedTemplateIds`
 *   so each stage is covered exactly once per season.
 * - Every article/comment/post template id is tracked in the dynasty-wide used-id list.
 */

const MAX_FEED_ITEMS = 16;
const MAX_FEED_POSTS = 16;
const MAX_GENERAL_USED_IDS = 90;
const MAX_LONG_LIVED_USED_IDS = 700;
export const MAX_TITLE_RACE_ITEMS_PER_ROUND = 2;
export const MAX_CUP_ITEMS_PER_UPDATE = 2;
/** Points two clubs of a title duel may lie apart, and each of them behind the leader */
const TITLE_DUEL_GAP = 9;

const CUP_STAGE_ORDER: CupStageId[] = ['r16', 'qf', 'sf', 'final'];
const CUP_STAGE_KO: Record<CupStageId, string> = {
  r16: '16강',
  qf: '8강',
  sf: '4강',
  final: '결승',
};
const CUP_NEXT_STEP: Record<CupStageId, string> = {
  r16: '8강 진출',
  qf: '4강 진출',
  sf: '결승 진출',
  final: '우승',
};

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickBySeed<T>(arr: readonly T[], seed: string): T {
  return arr[stableHash(seed) % arr.length];
}

function pickHandles(seed: string, count: number): string[] {
  const out: string[] = [];
  let step = 0;
  while (out.length < count && step < 80) {
    const h = pickBySeed(COMMUNITY_HANDLES, `${seed}-h-${step}`);
    if (!out.includes(h)) out.push(h);
    step += 1;
  }
  return out;
}

export function isLongLivedNewsTemplateId(id: string): boolean {
  return LONG_LIVED_TEMPLATE_ID_PREFIXES.some((p) => id.startsWith(p));
}

/**
 * Merges used template id lists (oldest → newest). Ordinary ids keep the existing rolling
 * 90-id window, while cup / title-race ids and coverage markers are kept for the whole
 * 3-season dynasty (bounded) so those sentences never repeat until their pool is exhausted.
 */
export function mergeUsedNewsTemplateIds(...lists: ReadonlyArray<readonly string[] | undefined>): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  // Walk newest → oldest so the most recent occurrence wins, then reverse.
  const flat = lists.flatMap((l) => l ?? []);
  for (let i = flat.length - 1; i >= 0; i -= 1) {
    const id = flat[i];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    order.push(id);
  }
  order.reverse();
  const longLived = order.filter(isLongLivedNewsTemplateId).slice(-MAX_LONG_LIVED_USED_IDS);
  const general = order.filter((id) => !isLongLivedNewsTemplateId(id)).slice(-MAX_GENERAL_USED_IDS);
  return [...longLived, ...general];
}

/** Anti-repetition tracker shared by every builder in one generation pass. */
export interface UsedTemplateTracker {
  used: Set<string>;
  /** Oldest → newest order, used for least-recently-used fallback once a pool is exhausted */
  order: string[];
  added: string[];
}

export function createUsedTemplateTracker(...lists: ReadonlyArray<readonly string[] | undefined>): UsedTemplateTracker {
  const order = mergeUsedNewsTemplateIds(...lists);
  return { used: new Set(order), order, added: [] };
}

function markUsed(tracker: UsedTemplateTracker, id: string): void {
  tracker.used.add(id);
  tracker.order = [...tracker.order.filter((x) => x !== id), id];
  tracker.added.push(id);
}

/**
 * Picks a template whose id has not been used in this dynasty. Once the whole pool is used,
 * falls back to the least-recently-used one instead of a random repeat.
 */
export function pickFreshTemplate<T extends { id: string }>(
  pool: readonly T[],
  tracker: UsedTemplateTracker,
  seed: string,
): T {
  const fresh = pool.filter((t) => !tracker.used.has(t.id));
  let chosen: T;
  if (fresh.length > 0) {
    chosen = pickBySeed(fresh, seed);
  } else {
    const lastIdx = (t: T) => tracker.order.lastIndexOf(t.id);
    chosen = [...pool].sort((a, b) => lastIdx(a) - lastIdx(b))[0];
  }
  markUsed(tracker, chosen.id);
  return chosen;
}

function buildVoiceComments<C>(
  pools: Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]>,
  ctx: C,
  tracker: UsedTemplateTracker,
  seed: string,
): NewsCommunityComment[] {
  const handles = pickHandles(`${seed}-cm`, 5);
  const out: NewsCommunityComment[] = STORY_COMMENT_VOICES.map((voice, idx) => {
    const tpl = pickFreshTemplate(pools[voice], tracker, `${seed}-${voice}`);
    return {
      author: handles[idx] ?? pickBySeed(COMMUNITY_HANDLES, `${seed}-${voice}-a`),
      text: tpl.text(ctx),
      likes: Math.round((96 + (stableHash(`${seed}-${voice}-l`) % 260)) * (idx === 0 ? 1.3 : 1)),
    };
  });
  // Now and then a fifth comment. It is picked on its own, so it answers nobody.
  if (stableHash(`${seed}-reply`) % 2 === 0) {
    const tpl = pickFreshTemplate(pools.diehard, tracker, `${seed}-reply-dh`);
    out.splice(2, 0, {
      author: handles[4] ?? pickBySeed(COMMUNITY_HANDLES, `${seed}-reply-a`),
      text: tpl.text(ctx),
      likes: 48 + (stableHash(`${seed}-reply-l`) % 120),
    });
  }
  return out;
}

/** Nobody writes two posts of one round: a name that is on the page already gives way to the next free one */
export function withFreshAuthors(
  posts: readonly CommunityBoardPost[],
  onPage: readonly CommunityBoardPost[] = [],
): CommunityBoardPost[] {
  const taken = new Set(onPage.map((p) => p.author));
  return posts.map((post) => {
    let author = post.author;
    if (taken.has(author)) {
      const busy = new Set([...taken, ...post.comments.map((c) => c.author)]);
      const from = stableHash(`${post.id}-author`) % COMMUNITY_HANDLES.length;
      const free = COMMUNITY_HANDLES.findIndex((_, i) => !busy.has(COMMUNITY_HANDLES[(from + i) % COMMUNITY_HANDLES.length]));
      if (free >= 0) author = COMMUNITY_HANDLES[(from + free) % COMMUNITY_HANDLES.length];
    }
    taken.add(author);
    return author === post.author ? post : { ...post, author };
  });
}

/** Pictures that led the last `count` pages of the feed, newest first: one page is one round of one competition */
export function recentLeadScenes(items: readonly SeasonNewsItem[], count: number): Array<NewsHeroVisualMeta['kind'] | undefined> {
  const leads = new Map<string, SeasonNewsItem>();
  for (const it of items) {
    if (it.category === 'community') continue;
    const page = `${it.competition === 'ucl' ? 'ucl' : 'league'}-${it.round}`;
    const lead = leads.get(page);
    if (!lead) {
      if (leads.size >= count) break;
      leads.set(page, it);
    } else if ((it.priority ?? 50) > (lead.priority ?? 50)) leads.set(page, it);
  }
  return [...leads.values()].map((it) => it.visualMeta?.kind);
}

/** The rain and the microphones have led two pages in a row: a third defeat gets another picture */
export function isPressSceneWorn(items: readonly SeasonNewsItem[]): boolean {
  const last = recentLeadScenes(items, 2);
  return last.length === 2 && last.every((kind) => kind === 'crisis_press');
}

function instantiatePost<C>(params: {
  template: StoryPostTemplate<C>;
  ctx: C;
  id: string;
  round: number;
  competition: 'league' | 'cup';
  topicKey: string;
  seed: string;
}): CommunityBoardPost {
  const { template, ctx, id, round, competition, topicKey, seed } = params;
  const rawComments = template.comments(ctx);
  const handles = pickHandles(seed, rawComments.length + 1);
  const hotBoost = template.hotWeight === 2 ? 1.55 : 1;
  return {
    id,
    round,
    competition,
    boardTag: template.boardTag,
    title: template.title(ctx),
    author: handles[0] ?? 'ㅇㅇ(223.38)',
    body: template.body(ctx),
    views: Math.round((2600 + (stableHash(`${seed}-v`) % 4800)) * hotBoost),
    upvotes: Math.round((130 + (stableHash(`${seed}-u`) % 260)) * hotBoost),
    downvotes: 6 + (stableHash(`${seed}-d`) % 38),
    comments: rawComments.map((rc, idx) => ({
      author: handles[idx + 1] ?? pickBySeed(COMMUNITY_HANDLES, `${seed}-cm-${idx}`),
      text: rc.text,
      likes: Math.round((58 + (stableHash(`${seed}-l-${idx}`) % 210)) * (idx === 0 ? 1.25 : 1)),
      ...(rc.isReply ? { isReply: true } : {}),
    })),
    topicKey,
    templateId: template.id,
  };
}

type FormResult = 'W' | 'D' | 'L';

function countForm(form: readonly FormResult[] | undefined): { w: number; d: number; l: number } {
  const recent = (form ?? []).slice(-5);
  return {
    w: recent.filter((f) => f === 'W').length,
    d: recent.filter((f) => f === 'D').length,
    l: recent.filter((f) => f === 'L').length,
  };
}

/** Last-5 form as counts, e.g. `3승 2무` (zero buckets omitted). */
export function renderForm(form: readonly FormResult[] | undefined): string {
  if (!form || form.length === 0) return '기록 없음';
  const { w, d, l } = countForm(form);
  return [w > 0 ? `${w}승` : '', d > 0 ? `${d}무` : '', l > 0 ? `${l}패` : '']
    .filter(Boolean)
    .join(' ');
}

/** Drops slump-only / hot-form-only lines that would contradict the club's actual last-5 form. */
export function filterPoolByForm<T extends { id: string }>(
  pool: readonly T[],
  form: readonly FormResult[] | undefined,
): readonly T[] {
  const { w, l } = countForm(form);
  const fits = (id: string) => {
    if (TITLE_SLUMP_ONLY_TEMPLATE_IDS.has(id)) return l >= 2;
    if (TITLE_HOT_FORM_TEMPLATE_IDS.has(id)) return w >= 3 && l <= 1;
    return true;
  };
  const kept = pool.filter((t) => fits(t.id));
  return kept.length > 0 ? kept : pool;
}

function filterVoicePoolsByForm<C>(
  pools: Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]>,
  form: readonly FormResult[] | undefined,
): Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]> {
  const out = {} as Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]>;
  for (const voice of STORY_COMMENT_VOICES) out[voice] = filterPoolByForm(pools[voice], form);
  return out;
}

/** Leaves out lines whose premise does not hold this time (a voice never ends up empty) */
function withoutTemplateIds<C>(
  pools: Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]>,
  ids: ReadonlySet<string>,
): Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]> {
  const out = {} as Record<StoryCommentVoice, readonly StoryCommentTemplate<C>[]>;
  for (const voice of STORY_COMMENT_VOICES) {
    const kept = pools[voice].filter((t) => !ids.has(t.id));
    out[voice] = kept.length > 0 ? kept : pools[voice];
  }
  return out;
}

/** v12.91.0: what the opponent's star did in the match rules out the lines that say the opposite. */
function linesAgainstOppStar(res: MatchResult, starName: string | undefined): ReadonlySet<string> {
  const row = res.playerRatings.find((r) => r.teamId !== USER_CLUB_ID && r.playerName === starName);
  const shone = Boolean(row && row.goals + row.assists > 0);
  const quiet = Boolean(row && row.minutesPlayed > 0 && !shone);
  return new Set([
    ...(shone ? [] : OPP_STAR_SHONE_TEMPLATE_IDS),
    ...(quiet ? [] : OPP_STAR_QUIET_TEMPLATE_IDS),
  ]);
}

/** Keeps the game's own table order (incl. its tie-breakers) and only sorts an unsorted input. */
function sortStandings(rows: readonly StandingRow[]): StandingRow[] {
  const alreadySorted = rows.every((r, i) => i === 0 || rows[i - 1].points >= r.points);
  if (alreadySorted) return [...rows];
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor,
  );
}

export interface ClubStarInfo {
  name: string;
  id: string;
  stat: string;
  ovr: number;
  position?: Player['position'];
  /** league goals this season */
  goals: number;
}

/** Key star of a club: its top league scorer (goals for this club only, ≥1), else the highest OVR player. */
export function findClubKeyStar(
  roster: readonly Player[],
  allPlayerStats: Record<string, PlayerSeasonStats>,
  clubId: string,
): ClubStarInfo | null {
  if (roster.length === 0) return null;
  const scorers = roster
    .map((p) => ({ p, goals: extractClubStintAsSeasonStats(allPlayerStats[p.id], clubId)?.goals ?? 0 }))
    .filter((x) => x.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.p.ovr - a.p.ovr);
  if (scorers[0]) {
    const { p, goals } = scorers[0];
    return { name: p.name, id: p.id, stat: `리그 ${goals}골`, ovr: p.ovr, position: p.position, goals };
  }
  // nobody has scored yet: the best outfield player, since the posts talk about him on the ball
  const outfield = roster.filter((p) => p.position !== 'GK');
  const top = [...(outfield.length > 0 ? outfield : roster)].sort((a, b) => b.ovr - a.ovr)[0];
  return { name: top.name, id: top.id, stat: `OVR ${top.ovr}`, ovr: top.ovr, position: top.position, goals: 0 };
}

type ScoreLine = Pick<MatchResult, 'homeTeamId' | 'homeGoals' | 'awayGoals'>;

function resultPointsFor(teamId: string, res: ScoreLine): 0 | 1 | 3 {
  const isHome = res.homeTeamId === teamId;
  const gf = isHome ? res.homeGoals : res.awayGoals;
  const ga = isHome ? res.awayGoals : res.homeGoals;
  if (gf > ga) return 3;
  if (gf === ga) return 1;
  return 0;
}

interface PreRoundRow {
  teamId: string;
  teamName: string;
  points: number;
  goalDifference: number;
  goalsFor: number;
  played: number;
}

/**
 * Reconstructs the table as it stood BEFORE `round` was played, using the real fixture
 * results of that round (falls back to each row's latest form entry).
 */
export function reconstructPreRoundStandings(
  standings: readonly StandingRow[],
  fixtures: readonly Fixture[] | undefined,
  round: number,
): PreRoundRow[] {
  const roundResults = new Map<string, ScoreLine>();
  for (const f of fixtures ?? []) {
    const score = f.round === round ? getFixtureScore(f) : null;
    if (!score) continue;
    const line: ScoreLine = { homeTeamId: f.homeTeamId, ...score };
    roundResults.set(f.homeTeamId, line);
    roundResults.set(f.awayTeamId, line);
  }
  const rows = standings.map((row) => {
    const res = roundResults.get(row.teamId);
    if (res) {
      const isHome = res.homeTeamId === row.teamId;
      const gf = isHome ? res.homeGoals : res.awayGoals;
      const ga = isHome ? res.awayGoals : res.homeGoals;
      return {
        teamId: row.teamId,
        teamName: row.teamName,
        points: row.points - resultPointsFor(row.teamId, res),
        goalDifference: row.goalDifference - (gf - ga),
        goalsFor: row.goalsFor - gf,
        played: Math.max(0, row.played - 1),
      };
    }
    const last = row.form[row.form.length - 1];
    const fallbackRoundPlayed = row.played >= round && Boolean(last);
    const pts = fallbackRoundPlayed ? (last === 'W' ? 3 : last === 'D' ? 1 : 0) : 0;
    return {
      teamId: row.teamId,
      teamName: row.teamName,
      points: row.points - pts,
      goalDifference: row.goalDifference,
      goalsFor: row.goalsFor,
      played: fallbackRoundPlayed ? row.played - 1 : row.played,
    };
  });
  return rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor ||
      a.teamName.localeCompare(b.teamName, 'ko'),
  );
}

/**
 * Title magic number for the leader: the combined points the leader must gain and the
 * runner-up must drop so that the runner-up can no longer catch up (ties broken in favour
 * of nobody, hence +1). ≤ 0 means the title is mathematically clinched.
 */
export function computeTitleMagicNumber(params: {
  leaderPoints: number;
  secondPoints: number;
  secondPlayed: number;
  totalRounds: number;
}): number {
  const secondRemaining = Math.max(0, params.totalRounds - params.secondPlayed);
  return params.secondPoints + secondRemaining * 3 - params.leaderPoints + 1;
}

/** Round from which magic-number stories run (round 30 of 38, proportionally 27 of 34). */
export function getMagicNumberStartRound(totalRounds: number): number {
  return Math.max(1, Math.round((totalRounds * 30) / 38));
}

function buildArticleItem<C>(params: {
  id: string;
  round: number;
  competition: 'league' | 'cup';
  category: SeasonNewsItem['category'];
  sourceLabel: string;
  priority: number;
  topicKey: string;
  template: StoryArticleTemplate<C>;
  ctx: C;
  spoilerTag: string;
  visualMeta: NewsHeroVisualMeta;
  comments: NewsCommunityComment[];
}): SeasonNewsItem {
  return {
    id: params.id,
    round: params.round,
    competition: params.competition,
    category: params.category,
    sourceLabel: params.sourceLabel,
    priority: params.priority,
    topicKey: params.topicKey,
    templateId: params.template.id,
    headline: params.template.headline(params.ctx),
    body: params.template.body(params.ctx),
    spoilerTag: params.spoilerTag,
    visualMeta: params.visualMeta,
    comments: params.comments,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// TITLE RACE (six-pointer) — built per league round
// ─────────────────────────────────────────────────────────────────────────────

export interface BuildTitleRaceStoriesParams {
  genKey: string;
  round: number;
  totalRounds: number;
  userClubName: string;
  userClubPrimaryColor: string;
  clubs: readonly Club[];
  aiRosters: Record<string, Player[]>;
  standings: readonly StandingRow[];
  fixtures?: readonly Fixture[];
  lastUserMatch: MatchResult | null;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  squad: readonly Player[];
  existingItems: readonly SeasonNewsItem[];
  tracker: UsedTemplateTracker;
  isLastSeason?: boolean;
}

export interface TitleRaceStoriesResult {
  items: SeasonNewsItem[];
  posts: CommunityBoardPost[];
  kinds: TitleStoryKind[];
}

interface TitleCandidate {
  kind: TitleStoryKind;
  priority: number;
  rivalId: string;
  score?: string;
  hero?: { name: string; id?: string; rating: string };
  isWin?: boolean;
  isLoss?: boolean;
  /** the preview: where the next match is played */
  venue?: 'home' | 'away';
  /** The match this story is about */
  match?: MatchResult;
  margin?: number;
}

const TITLE_SOURCE: Record<TitleStoryKind, string> = {
  six_preview: '빅매치 프리뷰 · 우승 경쟁',
  six_win: '우승 경쟁 리포트',
  six_draw: '우승 경쟁 리포트',
  six_loss: '우승 경쟁 리포트',
  retake_first: '순위표 속보',
  stretch_away: '순위표 분석',
  chaser_closing: '순위표 분석',
  magic_number: '우승 카운트다운',
  title_clinched: '리그 우승 확정 속보',
  final_day_title: '최종 라운드 속보',
  final_day_heartbreak: '최종 라운드 속보',
};

function pointsPhrase(points: number): string {
  return `승점 ${points}점`;
}

function describeGap(club: string, clubPts: number, rival: string, rivalPts: number): { gap: number; gapTag: string; gapLine: string } {
  const diff = clubPts - rivalPts;
  const gap = Math.abs(diff);
  if (diff === 0) {
    return { gap: 0, gapTag: '승점 동률', gapLine: `두 팀은 ${josa(pointsPhrase(clubPts), '으로/로')} 동률입니다.` };
  }
  return {
    gap,
    gapTag: `${gap}점 차`,
    gapLine: diff > 0
      ? `${josa(club, '이/가')} ${rival}보다 승점 ${gap}점 앞서 있습니다.`
      : `${josa(club, '이/가')} ${rival}에 승점 ${gap}점 뒤져 있습니다.`,
  };
}

function leadTagFor(lead: number): string {
  if (lead <= 0) return '승점 동률';
  if (lead <= 2) return `단 ${lead}점 차`;
  return `${lead}점 차`;
}

/**
 * v12.91.0: where our league title stands — settled for us, settled against us, or still open.
 * One answer for every article and post, so no text keeps chasing a title that is already decided.
 */
export function leagueTitleState(
  standings: readonly StandingRow[],
  totalRounds: number,
): 'won' | 'open' | 'gone' | undefined {
  const table = sortStandings(standings);
  const ours = table.find((r) => r.teamId === USER_CLUB_ID);
  if (!ours || table.length < 2) return undefined;
  const left = (r: StandingRow) => Math.max(0, totalRounds - r.played) * 3;
  if (table.every((r) => left(r) === 0)) return table[0].teamId === USER_CLUB_ID ? 'won' : 'gone';
  const rivals = table.filter((r) => r.teamId !== USER_CLUB_ID);
  if (rivals.every((r) => r.points + left(r) < ours.points)) return 'won';
  if (rivals.some((r) => r.points > ours.points + left(ours))) return 'gone';
  return 'open';
}

export function buildTitleRaceStories(params: BuildTitleRaceStoriesParams): TitleRaceStoriesResult {
  const {
    genKey,
    round,
    totalRounds,
    userClubName,
    userClubPrimaryColor,
    clubs,
    aiRosters,
    standings,
    fixtures,
    lastUserMatch,
    allPlayerStats,
    squad,
    existingItems,
    tracker,
    isLastSeason = false,
  } = params;

  const empty: TitleRaceStoriesResult = { items: [], posts: [], kinds: [] };
  const table = sortStandings(standings);
  if (table.length < 4 || round < 5) return empty;
  const userIdx = table.findIndex((r) => r.teamId === USER_CLUB_ID);
  if (userIdx < 0) return empty;
  const userRow = table[userIdx];
  const userRank = userIdx + 1;
  const leader = table[0];
  const remaining = Math.max(0, totalRounds - userRow.played);
  const pre = reconstructPreRoundStandings(table, fixtures, round);
  const preUserIdx = pre.findIndex((r) => r.teamId === USER_CLUB_ID);
  const preUserRank = preUserIdx + 1;
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const rankOf = (id: string) => table.findIndex((r) => r.teamId === id) + 1;
  const preRankOf = (id: string) => pre.findIndex((r) => r.teamId === id) + 1;
  const titleState = leagueTitleState(table, totalRounds);
  // v12.91.0: a gap the matches left cannot close is no title fight, and neither is a title already won
  const titleFightGap = Math.min(12, remaining * 3);
  /** Two clubs that can both still win the league, near the top and near each other; `left` = matches to come */
  const isTitleDuel = (top: number, ours: number, theirs: number, left: number): boolean => {
    const reach = Math.min(TITLE_DUEL_GAP, left * 3);
    return top - ours <= reach && top - theirs <= reach && Math.abs(ours - theirs) <= TITLE_DUEL_GAP;
  };
  const inTitleFight =
    titleState === 'open' && userRank <= 4 && leader.points - userRow.points <= titleFightGap;
  const preInTitleFight =
    titleState === 'open' &&
    preUserRank >= 1 &&
    preUserRank <= 4 &&
    pre[0].points - pre[preUserIdx].points <= Math.min(15, (remaining + 1) * 3);

  const recentTopic = (topicKey: string, window: number) =>
    existingItems.some((it) => it.topicKey === topicKey && round - it.round < window && round - it.round >= 0);

  const candidates: TitleCandidate[] = [];

  // A) Post-match reaction to a six-pointer played this round
  const userFixture = (fixtures ?? []).find(
    (f) =>
      f.round === round &&
      f.played &&
      (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
  );
  const playedRes: MatchResult | null =
    userFixture?.result ??
    (lastUserMatch &&
    lastUserMatch.round === round &&
    (lastUserMatch.competition ?? 'league') === 'league'
      ? lastUserMatch
      : null);
  if (playedRes && preInTitleFight) {
    const isHome = playedRes.homeTeamId === USER_CLUB_ID;
    const oppId = isHome ? playedRes.awayTeamId : playedRes.homeTeamId;
    const oppPreRank = preRankOf(oppId);
    if (
      oppPreRank >= 1 &&
      oppPreRank <= 4 &&
      isTitleDuel(pre[0].points, pre[preUserIdx].points, pre[oppPreRank - 1].points, remaining + 1)
    ) {
      const ug = isHome ? playedRes.homeGoals : playedRes.awayGoals;
      const og = isHome ? playedRes.awayGoals : playedRes.homeGoals;
      const mom = playedRes.playerRatings.find(
        (r) => r.playerId === playedRes.momPlayerId && r.teamId === USER_CLUB_ID,
      );
      const bestOurs = [...playedRes.playerRatings]
        .filter((r) => r.teamId === USER_CLUB_ID)
        .sort((a, b) => b.rating - a.rating)[0];
      const heroRating = mom ?? bestOurs;
      const kind: TitleStoryKind = ug > og ? 'six_win' : ug === og ? 'six_draw' : 'six_loss';
      // v12.91.0: points dropped here may have ended the chase; then it is a defeat, not a title story
      const stillChasing = ug > og || leader.points - userRow.points <= titleFightGap;
      if (stillChasing) candidates.push({
        kind,
        priority: kind === 'six_win' ? 95 : kind === 'six_loss' ? 93 : 88,
        rivalId: oppId,
        score: `${ug} - ${og}`,
        hero: heroRating
          ? { name: heroRating.playerName, id: heroRating.playerId, rating: heroRating.rating.toFixed(1) }
          : undefined,
        isWin: ug > og,
        isLoss: ug < og,
        match: playedRes,
        margin: ug - og,
      });
    }
  }

  // B) Situational standings stories (leader-centric)
  const second = table[1];
  if (userRank === 1 && second) {
    const lead = userRow.points - second.points;
    const preLead = preUserRank === 1 && pre[1] ? pre[0].points - pre[1].points : 0;
    const magic = computeTitleMagicNumber({
      leaderPoints: userRow.points,
      secondPoints: second.points,
      secondPlayed: second.played,
      totalRounds,
    });
    const preSecond = pre.find((r) => r.teamId !== USER_CLUB_ID);
    const preMagic =
      preUserRank === 1 && preSecond
        ? computeTitleMagicNumber({
            leaderPoints: pre[preUserIdx].points,
            secondPoints: preSecond.points,
            secondPlayed: preSecond.played,
            totalRounds,
          })
        : Number.POSITIVE_INFINITY;
    const isFinalRound = round >= totalRounds;

    if (isFinalRound && preUserRank > 1) {
      candidates.push({ kind: 'final_day_title', priority: 108, rivalId: pre[0].teamId });
    } else if (magic <= 0 && preMagic > 0) {
      candidates.push({ kind: 'title_clinched', priority: 102, rivalId: second.teamId });
    } else if (!isFinalRound && preUserRank > 1) {
      candidates.push({ kind: 'retake_first', priority: 94, rivalId: second.teamId });
    } else if (
      // v12.88 a race already won (or the last round played) has no chaser closing in and no lead to stretch
      remaining > 0 &&
      magic > 0 &&
      preUserRank === 1 &&
      lead <= 3 &&
      preLead - lead >= 2 &&
      !recentTopic('trc-chaser', 3)
    ) {
      candidates.push({ kind: 'chaser_closing', priority: 90, rivalId: second.teamId });
    } else if (
      round >= getMagicNumberStartRound(totalRounds) &&
      magic > 0 &&
      magic <= remaining * 3 &&
      !recentTopic('trc-magic', 3)
    ) {
      candidates.push({ kind: 'magic_number', priority: 90, rivalId: second.teamId });
    } else if (
      remaining > 0 &&
      magic > 0 &&
      preUserRank === 1 &&
      lead >= 5 &&
      lead - preLead >= 2 &&
      !recentTopic('trc-stretch', 5)
    ) {
      candidates.push({ kind: 'stretch_away', priority: 86, rivalId: second.teamId });
    }
  } else if (round >= totalRounds && userRank === 2 && preUserRank === 1) {
    candidates.push({ kind: 'final_day_heartbreak', priority: 106, rivalId: leader.teamId });
  }

  // C) Six-pointer preview for the NEXT league round
  if (round < totalRounds && inTitleFight) {
    const nextFixture = (fixtures ?? []).find(
      (f) =>
        f.round === round + 1 &&
        !f.played &&
        (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
    );
    if (nextFixture) {
      const oppId = nextFixture.homeTeamId === USER_CLUB_ID ? nextFixture.awayTeamId : nextFixture.homeTeamId;
      const oppRank = rankOf(oppId);
      if (
        oppRank >= 1 &&
        oppRank <= 4 &&
        isTitleDuel(leader.points, userRow.points, table[oppRank - 1].points, remaining)
      ) {
        candidates.push({ kind: 'six_preview', priority: 92, rivalId: oppId, venue: nextFixture.homeTeamId === USER_CLUB_ID ? 'home' : 'away' });
      }
    }
  }

  if (candidates.length === 0) return empty;

  const chosen = [...candidates]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, MAX_TITLE_RACE_ITEMS_PER_ROUND);

  // Shared numbers
  const ourStar = findClubKeyStar(squad, allPlayerStats, USER_CLUB_ID);
  const items: SeasonNewsItem[] = [];
  const kinds: TitleStoryKind[] = [];
  let postFamilyKind: TitleStoryKind | null = null;
  let postCtx: TitleRaceContext | null = null;
  let postUntrueIds: ReadonlySet<string> = new Set();

  for (const cand of chosen) {
    const rivalRow = table.find((r) => r.teamId === cand.rivalId);
    if (!rivalRow) continue;
    const rivalClub = clubsById.get(cand.rivalId);
    const rivalName = rivalClub?.name ?? rivalRow.teamName;
    const rivalStar = findClubKeyStar(aiRosters[cand.rivalId] ?? [], allPlayerStats, cand.rivalId);
    const gapInfo = describeGap(userClubName, userRow.points, rivalName, rivalRow.points);
    const chaserRow = userRank === 1 ? second : leader;
    const lead = userRank === 1 && second ? userRow.points - second.points : 0;
    const magic =
      userRank === 1 && second
        ? computeTitleMagicNumber({
            leaderPoints: userRow.points,
            secondPoints: second.points,
            secondPlayed: second.played,
            totalRounds,
          })
        : 0;
    const prevLeaderRow = pre[0];
    const prevLeaderName =
      prevLeaderRow && prevLeaderRow.teamId !== USER_CLUB_ID
        ? clubsById.get(prevLeaderRow.teamId)?.name ?? prevLeaderRow.teamName
        : rivalName;
    const ctx: TitleRaceContext = {
      club: userClubName,
      rival: rivalName,
      rank: userRank,
      rivalRank: rankOf(cand.rivalId),
      points: userRow.points,
      rivalPoints: rivalRow.points,
      gap: gapInfo.gap,
      gapTag: gapInfo.gapTag,
      gapLine: gapInfo.gapLine,
      rivalStar: rivalStar?.name ?? rivalName,
      rivalStarStat: rivalStar?.stat ?? `리그 ${rankOf(cand.rivalId)}위`,
      ourStar: ourStar?.name ?? userClubName,
      ourStarStat: ourStar?.stat ?? `리그 ${userRank}위`,
      form: renderForm(userRow.form),
      rivalForm: renderForm(rivalRow.form),
      score: cand.score ?? 'VS',
      hero: cand.hero?.name ?? ourStar?.name ?? userClubName,
      heroRating: cand.hero?.rating ?? '7.0',
      round,
      matchRound: round + 1,
      remaining,
      magic: Math.max(0, magic),
      chaser: chaserRow ? clubsById.get(chaserRow.teamId)?.name ?? chaserRow.teamName : rivalName,
      lead: Math.max(0, lead),
      leadTag: leadTagFor(lead),
      prevLeader: prevLeaderName,
      clinchTag: remaining > 0 ? `${remaining}경기 남기고` : '최종 라운드에서',
      topGap: leader.points - userRow.points,
      rivalTopGap: leader.points - rivalRow.points,
      ...(isLastSeason ? { isLastSeason } : {}),
    };
    // Situational stories pivot around the chaser; six-pointers around the opponent.
    if (cand.kind === 'final_day_heartbreak') {
      ctx.rival = clubsById.get(leader.teamId)?.name ?? leader.teamName;
    }

    const seed = `${genKey}-trc-${cand.kind}`;
    const template = pickFreshTemplate(
      filterPoolByForm(TITLE_ARTICLE_TEMPLATES[cand.kind], userRow.form),
      tracker,
      seed,
    );
    const titleVoices = filterVoicePoolsByForm(TITLE_COMMENT_POOLS[TITLE_KIND_TONE[cand.kind]], userRow.form);
    const comments = buildVoiceComments(
      withoutTemplateIds(
        titleVoices,
        new Set([
          // "they have a scorer and we do not" only when their best one really has more goals than ours
          ...((rivalStar?.goals ?? 0) > (ourStar?.goals ?? 0) ? [] : TITLE_RIVAL_SCORER_TEMPLATE_IDS),
          ...(cand.match ? [] : TITLE_HEAD_TO_HEAD_TEMPLATE_IDS),
        ]),
      ),
      ctx,
      tracker,
      seed,
    );
    const rivalColor = rivalClub?.primaryColor ?? rivalRow.primaryColor ?? '#64748b';
    const heroPlayer = cand.hero?.id ? squad.find((p) => p.id === cand.hero!.id) : undefined;
    const starPlayer = heroPlayer ?? (ourStar ? squad.find((p) => p.id === ourStar.id) : undefined);
    const visual = buildTitleVisual(cand, ctx, {
      userColor: userClubPrimaryColor,
      rivalColor,
      player: starPlayer,
    });
    const topicKey =
      cand.kind === 'magic_number'
        ? 'trc-magic'
        : cand.kind === 'stretch_away'
          ? 'trc-stretch'
          : cand.kind === 'chaser_closing'
            ? 'trc-chaser'
            : `trc-${cand.kind}-r${round}`;
    items.push(
      buildArticleItem({
        id: `${genKey}-trc-${cand.kind}`,
        round,
        competition: 'league',
        category: cand.kind === 'six_preview' ? 'tactics' : 'media',
        sourceLabel: TITLE_SOURCE[cand.kind],
        priority: cand.priority,
        topicKey,
        template,
        ctx,
        spoilerTag: buildTitleSpoiler(cand.kind, ctx),
        visualMeta: visual,
        comments,
      }),
    );
    kinds.push(cand.kind);
    if (!postFamilyKind && TITLE_KIND_POST_FAMILY[cand.kind]) {
      postFamilyKind = cand.kind;
      postCtx = ctx;
      postUntrueIds = new Set([
        ...(cand.match ? linesAgainstOppStar(cand.match, rivalStar?.name) : []),
        ...((cand.margin ?? 1) > 1 ? CLOSE_WIN_TEMPLATE_IDS : []),
      ]);
    }
  }

  const posts: CommunityBoardPost[] = [];
  if (postFamilyKind && postCtx) {
    const family = TITLE_KIND_POST_FAMILY[postFamilyKind]!;
    const seed = `${genKey}-trc-post-${family}`;
    const tpl = pickFreshTemplate(
      filterPoolByForm(TITLE_POST_TEMPLATES[family], userRow.form).filter((t) => !postUntrueIds.has(t.id)),
      tracker,
      seed,
    );
    posts.push(
      instantiatePost({
        template: tpl,
        ctx: postCtx,
        id: `${genKey}-post-trc-${family}`,
        round,
        competition: 'league',
        topicKey: `trc-post-${family}-r${round}`,
        seed,
      }),
    );
  }

  return { items, posts, kinds };
}

function buildTitleSpoiler(kind: TitleStoryKind, t: TitleRaceContext): string {
  switch (kind) {
    case 'six_preview':
      return `${t.matchRound}R 선두권 맞대결 · ${t.gapTag} · 경계 대상 ${t.rivalStar}`;
    case 'six_win':
    case 'six_draw':
    case 'six_loss':
      return `선두권 맞대결 ${t.score} · 리그 ${t.rank}위 (승점 ${t.points})`;
    case 'retake_first':
      return `리그 1위로 올라섬 · 2위 ${josa(t.chaser, '과/와')} ${t.leadTag}`;
    case 'stretch_away':
      return `2위와 ${t.lead}점 차 · 남은 ${t.remaining}경기`;
    case 'chaser_closing':
      return `2위 ${josa(t.chaser, '과/와')} ${t.leadTag} · 남은 ${t.remaining}경기`;
    case 'magic_number':
      return `매직넘버 ${t.magic} · 남은 ${t.remaining}경기`;
    case 'title_clinched':
      return `리그 우승 확정 · 승점 ${t.points}`;
    case 'final_day_title':
      return `최종전 역전 우승 · 승점 ${t.points}`;
    case 'final_day_heartbreak':
      return `최종전 준우승 · 승점 ${t.points}`;
    default:
      return `리그 ${t.rank}위`;
  }
}

function buildTitleVisual(
  cand: TitleCandidate,
  t: TitleRaceContext,
  opts: { userColor: string; rivalColor: string; player?: Player },
): NewsHeroVisualMeta {
  const base: NewsHeroVisualMeta = {
    kind: 'tactical_bigmatch',
    leftLabel: t.club,
    rightLabel: t.rival,
    leftColor: opts.userColor,
    rightColor: opts.rivalColor,
    playerName: t.hero,
    playerSeed: opts.player?.id ?? t.hero,
    playerOvr: opts.player?.ovr,
    playerPosition: opts.player?.position,
    ...(cand.match ? { venue: resolveMatchVenue(cand.match, USER_CLUB_ID) } : {}),
  };
  switch (cand.kind) {
    case 'six_preview':
      return { ...base, kind: 'derby_clash', venue: cand.venue, playerName: t.ourStar, scoreText: 'VS', badgeText: `선두권 맞대결 · ${t.gapTag}` };
    case 'six_win':
      return { ...base, kind: 'derby_clash', scoreText: t.score, badgeText: '선두권 맞대결 승리', isWin: true };
    case 'six_draw':
      return { ...base, kind: 'derby_clash', scoreText: t.score, badgeText: '선두권 맞대결 무승부' };
    case 'six_loss':
      return { ...base, kind: 'crisis_press', scoreText: t.score, badgeText: '선두권 맞대결 패배', isLoss: true };
    case 'retake_first':
      return { ...base, kind: 'title_race_magic', rightLabel: t.chaser, scoreText: '1위', badgeText: '리그 1위', isWin: true };
    case 'stretch_away':
      return { ...base, kind: 'title_race_magic', rightLabel: t.chaser, scoreText: `+${t.lead}`, badgeText: `2위와 ${t.lead}점 차` };
    case 'chaser_closing':
      return { ...base, kind: 'tactical_pressure', rightLabel: t.chaser, scoreText: `+${t.lead}`, badgeText: `쫓기는 선두 · ${t.leadTag}`, isLoss: true };
    case 'magic_number':
      return { ...base, kind: 'title_race_magic', rightLabel: t.chaser, scoreText: `M-${t.magic}`, badgeText: `매직넘버 ${t.magic}` };
    case 'title_clinched':
    case 'final_day_title':
      return { ...base, kind: 'title_parade', rightLabel: '리그 챔피언', badgeText: '리그 우승', isWin: true };
    case 'final_day_heartbreak':
      return { ...base, kind: 'crisis_press', scoreText: '2위', badgeText: '최종전에서 놓친 우승', isLoss: true };
    default:
      return base;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DOMESTIC CUP — appended whenever a cup stage resolves / approaches
// ─────────────────────────────────────────────────────────────────────────────

export interface GenerateCupStageNewsParams {
  prevFeed: SeasonNewsFeedState;
  seasonNumber: number;
  round: number;
  totalRounds: number;
  cup: DomesticCupState | null;
  userClubName: string;
  userClubPrimaryColor?: string;
  clubs: readonly Club[];
  aiRosters: Record<string, Player[]>;
  standings: readonly StandingRow[];
  /** Current user squad (starters + bench) — used for regulars / rotation detection */
  squad: readonly Player[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  dynastyUsedTemplateIds?: string[];
}

export function cupCoverageMarker(
  seasonNumber: number,
  cupId: string,
  type: 'res' | 'prev',
  stage: CupStageId,
): string {
  return `cov:s${seasonNumber}:${cupId}:${type}-${stage}`;
}

/** Minimum standings gap (in places) that makes a cup result a giant killing. */
export function getGiantKillingRankGap(leagueSize: number): number {
  return Math.max(6, Math.round(leagueSize * 0.3));
}

export interface CupUpsetInfo {
  winnerId: string;
  loserId: string;
  winnerRank: number;
  loserRank: number;
  rankGap: number;
}

/** Detects a giant killing: the winner sits clearly lower in the league table than the loser. */
export function detectCupGiantKilling(
  node: CupMatchNode,
  standings: readonly StandingRow[],
): CupUpsetInfo | null {
  if (!node.played || !node.winnerId) return null;
  const table = sortStandings(standings);
  const loserId = node.winnerId === node.homeTeamId ? node.awayTeamId : node.homeTeamId;
  const winnerRank = table.findIndex((r) => r.teamId === node.winnerId) + 1;
  const loserRank = table.findIndex((r) => r.teamId === loserId) + 1;
  if (winnerRank <= 0 || loserRank <= 0) return null;
  // The league table must mean something before calling anything an upset
  if ((table[winnerRank - 1]?.played ?? 0) < 3) return null;
  const rankGap = winnerRank - loserRank;
  if (rankGap < getGiantKillingRankGap(table.length)) return null;
  return { winnerId: node.winnerId, loserId, winnerRank, loserRank, rankGap };
}

export interface CupAmbition {
  /**
   * Before the trophy is won, one line for each step of the run: won the round of 16, won the
   * quarter-final, before the semi-final, won the semi-final, before the final. v12.91.0: one
   * league position used to end every cup article with the same sentence.
   */
  steps: readonly [string, string, string, string, string];
  /** After the final is won */
  wonAmbition: string;
  /** Headline tag after the final is won */
  trophyTag: string;
}

/** Frames the cup run with the league table only; Champions League progress is not known here. */
export function computeCupAmbition(params: {
  table: readonly StandingRow[];
  totalRounds: number;
}): CupAmbition {
  const { table, totalRounds } = params;
  const userIdx = table.findIndex((r) => r.teamId === USER_CLUB_ID);
  if (userIdx < 0) {
    return {
      steps: [
        '올 시즌 들어 올릴 수 있는 트로피입니다.',
        '트로피까지 남은 경기가 줄었습니다.',
        '이기면 다음은 결승입니다.',
        '이제 한 경기만 더 이기면 됩니다.',
        '이 경기를 이기면 트로피를 듭니다.',
      ],
      wonAmbition: '올 시즌 진열장에 트로피가 들어왔습니다.',
      trophyTag: '트로피 들고 돌아간다',
    };
  }
  const user = table[userIdx];
  const rank = userIdx + 1;
  const remaining = Math.max(0, totalRounds - user.played);
  const second = table[1];
  if (rank === 1 && second) {
    const magic = computeTitleMagicNumber({
      leaderPoints: user.points,
      secondPoints: second.points,
      secondPlayed: second.played,
      totalRounds,
    });
    if (magic <= 0) {
      return {
        steps: [
          '리그 우승은 이미 확정했습니다. 이 컵까지 들면 더블입니다.',
          '리그 트로피는 이미 챙겼습니다. 국내에 남은 트로피는 이 컵입니다.',
          '리그 우승을 확정한 뒤라 컵에 힘을 쏟을 수 있습니다.',
          '리그 우승은 정해졌고, 더블까지는 한 경기입니다.',
          '리그 1위는 확정입니다. 이 경기를 이기면 더블입니다.',
        ],
        wonAmbition: '먼저 확정한 리그 우승까지 더해 더블입니다.',
        trophyTag: '리그 이어 컵까지 더블',
      };
    }
    return {
      steps: [
        `리그도 승점 ${user.points}점으로 선두라 더블이 보입니다.`,
        `리그에서도 1위입니다. 승점은 ${user.points}점입니다.`,
        '리그 선두 자리도 지켜야 해서 선발 명단을 짜기가 쉽지 않습니다.',
        '리그 1위와 컵 결승을 함께 챙기는 일정이 됐습니다.',
        `리그에서는 승점 ${user.points}점으로 1위입니다. 두 대회 모두 우승이 걸려 있습니다.`,
      ],
      wonAmbition: `리그에서도 승점 ${user.points}점으로 선두라 더블이 가까워졌습니다.`,
      trophyTag: '이제 리그까지 노린다',
    };
  }
  const leaderGap = table[0].points - user.points;
  // still in the title race: nobody speaks of one with more points to make up than that
  if (rank <= 4 && remaining > 0 && leaderGap <= Math.min(remaining, 9)) {
    const gapText = leaderGap === 0 ? '리그 선두와 승점이 같습니다.' : `리그 선두와는 ${leaderGap}점 차입니다.`;
    return {
      steps: [
        `${gapText} 리그와 컵을 함께 노립니다.`,
        `리그에서는 ${rank}위, 우승 경쟁도 아직 끝나지 않았습니다.`,
        `${gapText} 어느 대회도 놓을 수 없습니다.`,
        `리그 우승 경쟁과 컵 결승 준비를 함께 해야 합니다. ${gapText}`,
        `리그에서는 ${rank}위로 선두를 쫓고 있습니다. 먼저 들 수 있는 트로피는 이 컵입니다.`,
      ],
      wonAmbition: `${gapText} 이제 남은 목표는 리그입니다.`,
      trophyTag: '다음은 리그다',
    };
  }
  // out of reach for everybody but the calculator: the title is not lost yet, and not talked about either
  if (rank <= 4 && leaderGap <= remaining * 3 && remaining > 0) {
    return {
      steps: [
        `리그는 ${rank}위, 선두와는 ${leaderGap}점 차입니다. 지금 가장 가까운 트로피는 이 컵입니다.`,
        `리그 선두는 ${leaderGap}점 앞에 있습니다. 컵은 두 경기만 더 이기면 우승입니다.`,
        `리그 선두까지는 ${leaderGap}점, 컵 결승까지는 한 경기입니다.`,
        `리그에서는 선두와 ${leaderGap}점 차 ${rank}위입니다. 트로피는 컵이 더 가깝습니다.`,
        `리그 순위는 ${rank}위입니다. 컵은 이 경기만 이기면 우승입니다.`,
      ],
      wonAmbition: `리그는 ${rank}위, 진열장에는 컵 트로피가 먼저 들어왔습니다.`,
      trophyTag: '트로피 들고 돌아간다',
    };
  }
  if (rank <= 4) {
    return {
      steps: [
        `리그는 ${rank}위, 컵도 아직 살아 있습니다.`,
        '리그 우승은 놓쳤지만 컵은 아직 우승할 수 있는 대회입니다.',
        `리그 ${rank}위 팀에게 지금 가장 가까운 트로피는 이 컵입니다.`,
        '리그에서 놓친 우승을 컵에서 노립니다.',
        `리그 순위는 ${rank}위입니다. 국내에서 들 수 있는 트로피는 이 컵 하나입니다.`,
      ],
      wonAmbition: `리그 ${rank}위에 컵 트로피까지 챙겼습니다.`,
      trophyTag: '트로피 들고 돌아간다',
    };
  }
  return {
    steps: [
      `리그는 ${rank}위지만 컵이 남아 있습니다.`,
      `리그 순위는 ${rank}위, 컵에서는 계속 이기고 있습니다.`,
      `리그 ${rank}위 팀이 컵에서는 마지막 네 팀 안에 들었습니다.`,
      '리그에서 아쉬웠던 만큼 컵 결승을 기다리는 마음이 큽니다.',
      `리그 ${rank}위 팀에게 찾아온 우승 기회입니다.`,
    ],
    wonAmbition: `리그는 ${rank}위지만 진열장에는 트로피가 들어왔습니다.`,
    trophyTag: '트로피로 달랜 시즌',
  };
}

interface CupStoryDraft {
  kind: CupStoryKind;
  stage: CupStageId;
  priority: number;
  ctx: CupStoryContext;
  visual: NewsHeroVisualMeta;
  spoiler: string;
  /** Community post tone for user-involved results */
  postTone?: 'up' | 'down';
  /** v12.91.0: lines and posts this match does not bear out */
  untrueIds?: ReadonlySet<string>;
}

function cupScoreLine(res: MatchResult, perspectiveId: string): { score: string; pens: string } {
  const isHome = res.homeTeamId === perspectiveId;
  const gf = isHome ? res.homeGoals : res.awayGoals;
  const ga = isHome ? res.awayGoals : res.homeGoals;
  const pen = res.extraTime?.penalties;
  const pens = pen
    ? isHome
      ? `${pen.homePenGoals}-${pen.awayPenGoals}`
      : `${pen.awayPenGoals}-${pen.homePenGoals}`
    : '';
  return { score: `${gf} - ${ga}`, pens };
}

function deciderSentence(res: MatchResult, score: string, pens: string): string {
  if (pens) return ` 120분 동안 ${josa(score, '으로/로')} 맞선 뒤 승부차기 ${josa(pens, '으로/로')} 결판이 났습니다.`;
  if (res.extraTime) return ' 연장까지 가서야 승부가 갈렸습니다.';
  return '';
}

/** Strong on its squad and on its place: a rich club in the lower half is nobody's favourite this season */
function isStrongCupSide(club: Club | undefined, rank: number): boolean {
  const strength = club ? (club.att + club.mid + club.def) / 3 : 78;
  return rank <= 4 || (strength >= 82.5 && rank <= 8);
}

/** Our goals of a cup tie, taken from its events; nothing when they do not add up to the score */
function ownGoalFacts(res: MatchResult): Pick<CupStoryContext, 'scorers' | 'ownGoals' | 'ahead'> {
  const facts = readMeeting(res);
  if (!facts?.goalsComplete) return {};
  const ours = facts.goals.filter((g) => g.teamId === USER_CLUB_ID);
  const credited = ours.filter((g) => !isOwnGoal(g));
  if (credited.some((g) => !g.scorerName)) return {};
  const minutesOf = new Map<string, number[]>();
  for (const g of credited) minutesOf.set(g.scorerName!, [...(minutesOf.get(g.scorerName!) ?? []), g.minute]);
  const { decider } = facts;
  const before = decider ? facts.goals.slice(0, facts.goals.indexOf(decider)) : [];
  return {
    // "지쿠 (80s)" gives up his own bracket for the minutes
    scorers: [...minutesOf].map(([name, minutes]) => `${name.replace(/\s*\([^)]*\)$/, '')}(${minutes.join('·')}분)`).join(', '),
    ownGoals: ours.length > credited.length ? `${ours.filter(isOwnGoal).map((g) => g.minute).join('·')}분` : '',
    ...(decider?.teamId === USER_CLUB_ID && !isOwnGoal(decider)
      ? { ahead: { name: decider.scorerName!, minute: decider.minute, level: before.length / 2 } }
      : {}),
  };
}

export function generateCupStageNewsFeed(params: GenerateCupStageNewsParams): SeasonNewsFeedState {
  const {
    prevFeed,
    seasonNumber,
    round,
    totalRounds,
    cup,
    userClubName,
    userClubPrimaryColor = '#10b981',
    clubs,
    aiRosters,
    standings,
    squad,
    allPlayerStats,
    dynastyUsedTemplateIds = [],
  } = params;
  if (!cup) return prevFeed;

  const tracker = createUsedTemplateTracker(dynastyUsedTemplateIds, prevFeed.usedTemplateIds);
  const markersToAdd: string[] = [];
  const table = sortStandings(standings);
  const rankOf = (id: string) => table.findIndex((r) => r.teamId === id) + 1;
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const nameOf = (id: string) =>
    id === USER_CLUB_ID ? userClubName : clubsById.get(id)?.name ?? table.find((r) => r.teamId === id)?.teamName ?? id;
  const colorOf = (id: string) =>
    id === USER_CLUB_ID ? userClubPrimaryColor : clubsById.get(id)?.primaryColor ?? '#64748b';
  const cupName = cup.meta.koreanName;
  const ambition = computeCupAmbition({ table, totalRounds });
  const ourStar = findClubKeyStar(squad, allPlayerStats, USER_CLUB_ID);
  const userRank = Math.max(1, rankOf(USER_CLUB_ID));
  const giantGap = getGiantKillingRankGap(table.length || 20);

  const baseCtx = (stage: CupStageId, oppId: string, isPreview = false): CupStoryContext => {
    const step = stage === 'r16' ? 0 : stage === 'qf' ? 1 : stage === 'final' ? 4 : isPreview ? 2 : 3;
    const oppStar = findClubKeyStar(aiRosters[oppId] ?? [], allPlayerStats, oppId);
    const oppRank = Math.max(1, rankOf(oppId));
    return {
      club: userClubName,
      cup: cupName,
      stage: CUP_STAGE_KO[stage],
      nextStep: CUP_NEXT_STEP[stage],
      opp: nameOf(oppId),
      oppRank,
      userRank,
      rankGap: Math.abs(userRank - oppRank),
      score: 'VS',
      pens: '',
      decider: '',
      hero: ourStar?.name ?? userClubName,
      heroRating: '7.0',
      ourStar: ourStar?.name ?? userClubName,
      oppStar: oppStar?.name ?? nameOf(oppId),
      ambition: ambition.steps[step],
      trophyTag: ambition.trophyTag,
      rotated: 0,
      rotatedNames: '',
      winner: '',
      loser: '',
      winnerRank: 0,
      loserRank: 0,
    };
  };

  /** The way ahead after a stage we won: the bracket already holds the next tie */
  const roadAhead = (stage: CupStageId): Pick<CupStoryContext, 'next' | 'beaten' | 'bestLeft'> => {
    const at = CUP_STAGE_ORDER.indexOf(stage);
    const nextStage = CUP_STAGE_ORDER[at + 1];
    const ties = nextStage ? (cup.rounds[nextStage] ?? []) : [];
    const isOurs = (m: CupMatchNode) => m.homeTeamId === USER_CLUB_ID || m.awayTeamId === USER_CLUB_ID;
    const otherOf = (m: CupMatchNode, id: string) => (m.homeTeamId === id ? m.awayTeamId : m.homeTeamId);
    const before = (at > 0 ? (cup.rounds[CUP_STAGE_ORDER[at - 1]] ?? []) : []).find((m) => isOurs(m) && m.winnerId === USER_CLUB_ID);
    const left = ties.flatMap((m) => [m.homeTeamId, m.awayTeamId]);
    const ranked = left.map((id) => ({ name: nameOf(id), rank: rankOf(id) })).sort((a, b) => a.rank - b.rank);
    const tie = ties.find(isOurs);
    const oppId = tie ? otherOf(tie, USER_CLUB_ID) : '';
    const theirs = (cup.rounds[stage] ?? []).find((m) => m.winnerId === oppId && m.result);
    return {
      ...(before ? { beaten: nameOf(otherOf(before, USER_CLUB_ID)) } : {}),
      ...(ranked.length > 0 && ranked.length === (cup.rounds[stage] ?? []).length && ranked[0].rank > 0 ? { bestLeft: ranked[0] } : {}),
      ...(tie && rankOf(oppId) > 0
        ? {
            next: {
              stage: CUP_STAGE_KO[nextStage],
              opp: nameOf(oppId),
              oppRank: rankOf(oppId),
              isHome: tie.homeTeamId === USER_CLUB_ID,
              round: cup.triggerRounds[at + 1],
              ...(theirs?.result ? { beat: { name: nameOf(otherOf(theirs, oppId)), ...cupScoreLine(theirs.result, oppId) } } : {}),
            },
          }
        : {}),
    };
  };

  const drafts: CupStoryDraft[] = [];

  // ── 1) RESULTS of newly resolved stages (latest fresh stage only; older uncovered stages are silently marked) ──
  const uncoveredStages = CUP_STAGE_ORDER.filter((stage) => {
    const matches = cup.rounds[stage] ?? [];
    return (
      matches.length > 0 &&
      matches.every((m) => m.played && m.result && m.winnerId) &&
      !tracker.used.has(cupCoverageMarker(seasonNumber, cup.meta.id, 'res', stage))
    );
  });
  const latestStage = uncoveredStages[uncoveredStages.length - 1];
  for (const stage of uncoveredStages) {
    markersToAdd.push(cupCoverageMarker(seasonNumber, cup.meta.id, 'res', stage));
  }
  const latestStageIdx = latestStage ? CUP_STAGE_ORDER.indexOf(latestStage) : -1;
  const latestIsFresh =
    latestStage !== undefined && round - (cup.triggerRounds[latestStageIdx] ?? round) <= 4;

  if (latestStage && latestIsFresh) {
    const stage = latestStage;
    const matches = cup.rounds[stage];
    const userNode = matches.find(
      (m) => m.homeTeamId === USER_CLUB_ID || m.awayTeamId === USER_CLUB_ID,
    );

    // 1a) User match story
    if (userNode?.result) {
      const res = userNode.result;
      const oppId = userNode.homeTeamId === USER_CLUB_ID ? userNode.awayTeamId : userNode.homeTeamId;
      const won = userNode.winnerId === USER_CLUB_ID;
      const { score, pens } = cupScoreLine(res, USER_CLUB_ID);
      const ctx = baseCtx(stage, oppId);
      ctx.score = score;
      ctx.pens = pens;
      ctx.decider = deciderSentence(res, score, pens);
      const userRatings = res.playerRatings.filter((r) => r.teamId === USER_CLUB_ID);
      const mom = userRatings.find((r) => r.playerId === res.momPlayerId);
      const hero = mom ?? [...userRatings].sort((a, b) => b.rating - a.rating)[0];
      if (hero) {
        ctx.hero = hero.playerName;
        ctx.heroRating = hero.rating.toFixed(1);
        ctx.heroIsMom = Boolean(mom);
      }
      // Rotation: league regulars (by starts) who did not start this cup match
      const startThreshold = Math.max(3, Math.floor(round * 0.5));
      const regulars = squad
        .map((p) => ({ p, starts: extractClubStintAsSeasonStats(allPlayerStats[p.id], USER_CLUB_ID)?.starts ?? 0 }))
        .filter((x) => x.starts >= startThreshold)
        .sort((a, b) => b.starts - a.starts)
        .slice(0, 11);
      const cupStarterIds = new Set(userRatings.filter((r) => !r.isSub).map((r) => r.playerId));
      const benchedRegulars = regulars
        .filter((x) => !cupStarterIds.has(x.p.id))
        .sort((a, b) => b.p.ovr - a.p.ovr);
      ctx.rotated = benchedRegulars.length;
      ctx.rotatedNames = benchedRegulars.slice(0, 2).map((x) => x.p.name).join('·');

      const oppRank = ctx.oppRank;
      const isStrongCupOpp = isStrongCupSide(clubsById.get(oppId), oppRank);
      const tableMeaningful = (table.find((r) => r.teamId === USER_CLUB_ID)?.played ?? 0) >= 3;
      const underdogWin = tableMeaningful && won && userRank - oppRank >= giantGap;
      const victim = tableMeaningful && !won && oppRank - userRank >= giantGap;
      const rotationGamble = !won && ctx.rotated >= 3;
      let kind: CupStoryKind;
      if (stage === 'final') kind = won ? 'final_win' : 'final_loss';
      else if (pens) kind = won ? 'shootout_win' : 'shootout_loss';
      else if (res.extraTime) kind = won ? 'extra_time_win' : 'extra_time_loss';
      else if (underdogWin) kind = 'giant_kill_win';
      else if (victim) kind = rotationGamble ? 'cup_exit_rotation' : 'giant_kill_victim';
      else if (stage === 'sf') kind = won ? 'sf_win' : 'sf_loss';
      else if (won && isStrongCupOpp) kind = 'strong_win';
      else if (!won) kind = rotationGamble ? 'cup_exit_rotation' : 'cup_exit';
      else kind = 'plain_win';
      if (underdogWin || victim) ctx.rankGap = Math.abs(userRank - oppRank);
      if (kind === 'final_win') ctx.ambition = ambition.wonAmbition;
      // A final settled on penalties shows the shootout next to the 120-minute score
      if (pens && (kind === 'final_win' || kind === 'final_loss')) ctx.score = `${score} (PK ${pens})`;

      const strongBonus = isStrongCupOpp && stage !== 'final' ? 4 : 0;
      const priorityMap: Partial<Record<CupStoryKind, number>> = {
        final_win: 112,
        final_loss: 104,
        shootout_win: 98 + strongBonus,
        shootout_loss: 96 + strongBonus,
        extra_time_win: 96 + strongBonus,
        extra_time_loss: 94 + strongBonus,
        giant_kill_win: 100,
        giant_kill_victim: 97,
        cup_exit_rotation: 95,
        sf_win: 96 + strongBonus,
        strong_win: 92 + strongBonus,
        sf_loss: 96 + strongBonus,
        cup_exit: 90 + strongBonus,
        // above the upsets of other clubs, below every story of a big night
        plain_win: 80,
      };
      if (kind === 'plain_win') {
        const venue = resolveMatchVenue(res, USER_CLUB_ID);
        Object.assign(ctx, ownGoalFacts(res), roadAhead(stage), venue === 'neutral' ? {} : { venue });
      }
      const heroPlayer = hero ? squad.find((p) => p.id === hero.playerId) : undefined;
      const visualBase: NewsHeroVisualMeta = {
        kind: 'tactical_bigmatch',
        leftLabel: userClubName,
        rightLabel: ctx.opp,
        leftColor: userClubPrimaryColor,
        rightColor: colorOf(oppId),
        scoreText: pens ? `PK ${pens}` : score,
        venue: resolveMatchVenue(res, USER_CLUB_ID),
        playerName: ctx.hero,
        playerSeed: heroPlayer?.id ?? ctx.hero,
        playerOvr: heroPlayer?.ovr,
        playerPosition: heroPlayer?.position,
      };
      const visual: NewsHeroVisualMeta =
        kind === 'final_win'
          ? { ...visualBase, kind: 'title_parade', badgeText: `${cupName} 우승`, isWin: true }
          : won
            ? {
                ...visualBase,
                kind:
                  kind === 'giant_kill_win'
                    ? 'cup_giant_killing'
                    : isStrongCupOpp
                      ? 'derby_clash'
                      : 'tactical_bigmatch',
                badgeText:
                  kind === 'giant_kill_win'
                    ? '이변'
                    : pens
                      ? '승부차기 승리'
                      : res.extraTime
                        ? '연장 승리'
                        : isStrongCupOpp
                          ? `${CUP_STAGE_KO[stage]} · 강호 격파`
                          : CUP_NEXT_STEP[stage],
                isWin: true,
              }
            : {
                ...visualBase,
                kind: isPressSceneWorn(prevFeed.items.filter((it) => it.round !== round || it.competition === 'ucl')) ? 'tactical_pressure' : 'crisis_press',
                badgeText:
                  kind === 'cup_exit_rotation'
                    ? '주전 아끼다 탈락'
                    : kind === 'giant_kill_victim'
                      ? `리그 ${oppRank}위에 덜미 · 탈락`
                      : stage === 'final'
                        ? `${cupName} 준우승`
                        : `${CUP_STAGE_KO[stage]} 탈락`,
                isLoss: true,
              };
      drafts.push({
        kind,
        stage,
        priority: priorityMap[kind] ?? 88,
        ctx,
        visual,
        spoiler: won
          ? `${cupName} ${CUP_NEXT_STEP[stage]}${isStrongCupOpp && stage !== 'final' ? ' · 강호 격파' : ''} · ${score}${pens ? ` (PK ${pens})` : ''}`
          : `${cupName} ${stage === 'final' ? '준우승' : `${CUP_STAGE_KO[stage]} 탈락`} · ${score}${pens ? ` (PK ${pens})` : ''}`,
        // the board shouts about the big nights only
        postTone: kind === 'plain_win' ? undefined : won ? 'up' : 'down',
        untrueIds: linesAgainstOppStar(res, ctx.oppStar),
      });
    }

    // 1b) Notable upset among other clubs this stage
    const otherUpsets = matches
      .filter((m) => m.homeTeamId !== USER_CLUB_ID && m.awayTeamId !== USER_CLUB_ID)
      .map((m) => ({ m, up: detectCupGiantKilling(m, table) }))
      .filter((x): x is { m: CupMatchNode; up: CupUpsetInfo } => Boolean(x.up))
      .sort((a, b) => b.up.rankGap - a.up.rankGap);
    const topUpset = otherUpsets[0];
    if (topUpset && topUpset.m.result && stage !== 'final') {
      const { m, up } = topUpset;
      const { score, pens } = cupScoreLine(m.result!, up.winnerId);
      const ctx = baseCtx(stage, up.loserId);
      ctx.winner = nameOf(up.winnerId);
      ctx.loser = nameOf(up.loserId);
      ctx.winnerRank = up.winnerRank;
      ctx.loserRank = up.loserRank;
      ctx.rankGap = up.rankGap;
      ctx.score = pens ? `${score} (PK ${pens})` : score;
      ctx.pens = pens;
      ctx.decider = deciderSentence(m.result!, score, pens);
      drafts.push({
        kind: 'other_upset',
        stage,
        priority: 78,
        ctx,
        visual: {
          kind: 'cup_giant_killing',
          leftLabel: ctx.winner,
          rightLabel: ctx.loser,
          leftColor: colorOf(up.winnerId),
          rightColor: colorOf(up.loserId),
          scoreText: pens ? `PK ${pens}` : score,
          playerName: ctx.winner,
          playerSeed: up.winnerId,
          badgeText: `${cupName} 이변`,
        },
        spoiler: `${cupName} ${CUP_STAGE_KO[stage]} 이변 · ${up.winnerRank}위 ${josa(ctx.winner, '이/가')} ${up.loserRank}위 ${ctx.loser} 격파`,
      });
    }

    // 1c) Final won by other clubs (user already out)
    if (stage === 'final' && !userNode) {
      const fin = matches[0];
      if (fin?.result && fin.winnerId) {
        const loserId = fin.winnerId === fin.homeTeamId ? fin.awayTeamId : fin.homeTeamId;
        const { score, pens } = cupScoreLine(fin.result, fin.winnerId);
        const ctx = baseCtx(stage, loserId);
        ctx.winner = nameOf(fin.winnerId);
        ctx.loser = nameOf(loserId);
        ctx.winnerRank = Math.max(1, rankOf(fin.winnerId));
        ctx.loserRank = Math.max(1, rankOf(loserId));
        ctx.rankGap = Math.abs(ctx.winnerRank - ctx.loserRank);
        ctx.score = pens ? `${score} (PK ${pens})` : score;
        ctx.pens = pens;
        ctx.decider = deciderSentence(fin.result, score, pens);
        drafts.push({
          kind: 'other_champion',
          stage,
          priority: 80,
          ctx,
          visual: {
            // their night, on neutral ground: nobody of ours is in the picture
            kind: 'derby_clash',
            leftLabel: ctx.winner,
            rightLabel: ctx.loser,
            leftColor: colorOf(fin.winnerId),
            rightColor: colorOf(loserId),
            scoreText: pens ? `PK ${pens}` : score,
            venue: 'neutral',
            playerName: ctx.winner,
            playerSeed: fin.winnerId,
            badgeText: `${cupName} 우승`,
          },
          spoiler: `${cupName} 우승 ${ctx.winner} · 결승 ${score}${pens ? ` (PK ${pens})` : ''}`,
        });
      }
    }
  }

  // ── 2) PREVIEWS for the user's upcoming semi-final / final ──
  for (const stage of ['sf', 'final'] as const) {
    const idx = CUP_STAGE_ORDER.indexOf(stage);
    const matches = cup.rounds[stage] ?? [];
    const userNode = matches.find(
      (m) => !m.played && (m.homeTeamId === USER_CLUB_ID || m.awayTeamId === USER_CLUB_ID),
    );
    const marker = cupCoverageMarker(seasonNumber, cup.meta.id, 'prev', stage);
    if (!userNode || tracker.used.has(marker)) continue;
    const triggerRound = cup.triggerRounds[idx] ?? 99;
    if (round < triggerRound - 1) continue;
    markersToAdd.push(marker);
    const oppId = userNode.homeTeamId === USER_CLUB_ID ? userNode.awayTeamId : userNode.homeTeamId;
    const ctx = baseCtx(stage, oppId, true);
    const kind: CupStoryKind = stage === 'final' ? 'final_preview' : 'sf_preview';
    const starPlayer = ourStar ? squad.find((p) => p.id === ourStar.id) : undefined;
    const isStrongCupOpp = isStrongCupSide(clubsById.get(oppId), ctx.oppRank);
    drafts.push({
      kind,
      stage,
      priority: stage === 'final' ? (isStrongCupOpp ? 108 : 104) : isStrongCupOpp ? 96 : 91,
      ctx,
      visual: {
        kind: 'derby_clash',
        leftLabel: userClubName,
        rightLabel: ctx.opp,
        leftColor: userClubPrimaryColor,
        rightColor: colorOf(oppId),
        scoreText: 'VS',
        venue: stage === 'final' ? 'neutral' : userNode.homeTeamId === USER_CLUB_ID ? 'home' : 'away',
        playerName: ctx.ourStar,
        playerSeed: starPlayer?.id ?? ctx.ourStar,
        playerOvr: starPlayer?.ovr,
        playerPosition: starPlayer?.position,
        badgeText:
          stage === 'final'
            ? `${cupName} 결승`
            : isStrongCupOpp
              ? `${cupName} 4강 · 강호와 만남`
              : `${cupName} 4강`,
      },
      spoiler: `${cupName} ${CUP_STAGE_KO[stage]} · 상대 ${ctx.opp}(리그 ${ctx.oppRank}위) · 경계 대상 ${ctx.oppStar}`,
    });
  }

  if (markersToAdd.length === 0) return prevFeed;
  for (const mk of markersToAdd) markUsed(tracker, mk);

  const chosen = [...drafts]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, MAX_CUP_ITEMS_PER_UPDATE);

  const newItems: SeasonNewsItem[] = [];
  let newPost: CommunityBoardPost | null = null;
  for (const d of chosen) {
    const seed = `s${seasonNumber}-${cup.meta.id}-${d.stage}-${d.kind}-r${round}`;
    const isFinal = d.stage === 'final';
    const template = pickFreshTemplate(
      d.stage === 'r16' || d.stage === 'qf'
        ? CUP_ARTICLE_TEMPLATES[d.kind]
        : CUP_ARTICLE_TEMPLATES[d.kind].filter((t) => !CUP_EARLY_EXIT_TEMPLATE_IDS.has(t.id)),
      tracker,
      seed,
    );
    const cupVoices = CUP_COMMENT_POOLS[CUP_KIND_TONE[d.kind]];
    const comments = buildVoiceComments(
      withoutTemplateIds(
        cupVoices,
        new Set([...(isFinal ? CUP_NOT_FINAL_TEMPLATE_IDS : []), ...(d.untrueIds ?? [])]),
      ),
      d.ctx,
      tracker,
      seed,
    );
    newItems.push(
      buildArticleItem({
        id: `cup-s${seasonNumber}-${cup.meta.id}-${d.stage}-${d.kind}`,
        round,
        competition: 'cup',
        category: d.kind.endsWith('preview') ? 'tactics' : 'media',
        sourceLabel: `${cupName} ${CUP_STAGE_KO[d.stage]} · ${d.kind.endsWith('preview') ? '프리뷰' : '매치 리포트'}`,
        priority: d.priority,
        topicKey: `cup-${cup.meta.id}-${d.stage}-${d.kind}`,
        template,
        ctx: d.ctx,
        spoilerTag: d.spoiler,
        visualMeta: d.visual,
        comments,
      }),
    );
    if (!newPost && d.postTone) {
      const postSeed = `${seed}-post`;
      const tpl = pickFreshTemplate(
        CUP_POST_TEMPLATES[d.postTone].filter(
          (t) => !(isFinal && CUP_NOT_FINAL_TEMPLATE_IDS.has(t.id)) && !d.untrueIds?.has(t.id),
        ),
        tracker,
        postSeed,
      );
      const post = instantiatePost({
        template: tpl,
        ctx: d.ctx,
        id: `cup-post-s${seasonNumber}-${cup.meta.id}-${d.stage}`,
        round,
        competition: 'cup',
        topicKey: `cup-post-${cup.meta.id}-${d.stage}`,
        seed: postSeed,
      });
      [newPost] = withFreshAuthors([post], (prevFeed.communityPosts ?? []).filter((p) => p.id !== post.id && p.round === round));
    }
  }

  const existingIds = new Set(prevFeed.items.map((it) => it.id));
  const freshItems = newItems.filter((it) => !existingIds.has(it.id));
  // what our manager said on the phone led the page until the tie was played: now the result does
  const isTieTold = freshItems.some(
    (it) => it.category === 'media' && it.visualMeta?.leftLabel === userClubName && it.visualMeta.scoreText !== 'VS',
  );
  const settled = isTieTold
    ? prevFeed.items.map((it) => (it.round === round && it.topicKey?.startsWith('phone-quote-') ? { ...it, priority: 70 } : it))
    : prevFeed.items;
  return {
    ...prevFeed,
    items: [...freshItems, ...settled].slice(0, MAX_FEED_ITEMS),
    communityPosts: newPost
      ? [newPost, ...(prevFeed.communityPosts ?? []).filter((p) => p.id !== newPost!.id)].slice(0, MAX_FEED_POSTS)
      : prevFeed.communityPosts,
    unreadCount: Math.min(9, prevFeed.unreadCount + freshItems.length),
    usedTemplateIds: mergeUsedNewsTemplateIds(prevFeed.usedTemplateIds, tracker.added),
  };
}
