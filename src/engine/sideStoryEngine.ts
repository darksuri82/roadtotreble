import {
  CASH_SALE_STORIES,
  FA_RELEASED_POSTS,
  FA_RELEASED_STORIES,
  FA_RUMOUR_POSTS,
  FA_RUMOUR_STORIES,
  LOAN_IN_STORIES,
  MEGA_HINT_POSTS,
  MEGA_HINT_STORIES,
  MOTM_STORIES,
  POTM_OTHERS_STORIES,
  POTM_OURS_STORIES,
  STYLE_UNLOCK_STORIES,
  TACTICS_DANGER_STORIES,
  TACTICS_WARNING_STORIES,
  TEAM_TOP_SCORER_STORIES,
  TICKET_BOOM_STORIES,
  TICKET_SLUMP_STORIES,
  YOUTH_CALL_UP_STORIES,
  YOUTH_ELSEWHERE_STORIES,
  YOUTH_GROWTH_STORIES,
  type SidePost,
  type YouthElsewhereContext,
} from '../data/news/sideStories';
import type { SeasonNewsItem } from '../types/dynasty';
import type { StoryArticle } from '../types/storyContext';
import { deskHash, gradePost, gradeWith, isGuarded, type StoryDesk } from './storyDeskEngine';

/** v13.1.0 the stories next to the match (awards, market, training, tickets, scorers) told from their own banks */

type ContextOf<B> = B extends ReadonlyArray<{ headline: (c: infer C) => string }>
  ? C
  : B extends ReadonlyArray<{ title: (c: infer C) => string }>
    ? C
    : never;

/** Short names of the banks in the saved deck: never rename one */
const SIDE_STORIES = {
  pm: POTM_OURS_STORIES,
  po: POTM_OTHERS_STORIES,
  mm: MOTM_STORIES,
  st: STYLE_UNLOCK_STORIES,
  yg: YOUTH_GROWTH_STORIES,
  yc: YOUTH_CALL_UP_STORIES,
  li: LOAN_IN_STORIES,
  cs: CASH_SALE_STORIES,
  fr: FA_RELEASED_STORIES,
  fm: FA_RUMOUR_STORIES,
  mg: MEGA_HINT_STORIES,
  td: TACTICS_DANGER_STORIES,
  tw: TACTICS_WARNING_STORIES,
  tb: TICKET_BOOM_STORIES,
  ts: TICKET_SLUMP_STORIES,
  gd: TEAM_TOP_SCORER_STORIES,
  yt: YOUTH_ELSEWHERE_STORIES,
} as const;

const SIDE_POSTS = { fq: FA_RUMOUR_POSTS, fs: FA_RELEASED_POSTS, mq: MEGA_HINT_POSTS } as const;

export type SideStoryKind = keyof typeof SIDE_STORIES;
export type SidePostKind = keyof typeof SIDE_POSTS;
export type SideStoryContext<K extends SideStoryKind> = ContextOf<(typeof SIDE_STORIES)[K]>;
export type SidePostContext<K extends SidePostKind> = ContextOf<(typeof SIDE_POSTS)[K]>;

/** A telling comes back once most of its bank was told after it; before that the engine keeps its own wording */
const restOf = (bank: readonly unknown[]): number => Math.ceil(bank.length * 0.7);

/**
 * Which entry introduced which young player of another club: two numbers for his name, the entry, and the page it was
 * written for. A full page may cut the story again: only when it is found there, the season takes the page's place.
 */
const YOUTH_LEDGER = 'ym';
const LEDGER_ROW = 4;
const NUMBERS = 36 ** 2;
type Introduction = readonly [high: number, low: number, at: number, page: number];
/** Pages start above every number of a season */
const PAGE_FROM = 10;
const PAGES_A_SEASON = 200;
const pageOf = (season: number, competition: string, round: number): number =>
  PAGE_FROM + season * PAGES_A_SEASON + (competition === 'ucl' ? PAGES_A_SEASON / 2 : 0) + round;

const ledgerOf = (desk: StoryDesk): Introduction[] => {
  const numbers = desk.usedOf(YOUTH_LEDGER);
  return Array.from({ length: Math.floor(numbers.length / LEDGER_ROW) }, (_, i) => {
    const [high, low, at, page] = numbers.slice(i * LEDGER_ROW, (i + 1) * LEDGER_ROW);
    return [high, low, at, page];
  });
};
const ledgerName = (player: string): [number, number] => {
  const hash = deskHash(player) % NUMBERS ** 2;
  return [Math.floor(hash / NUMBERS), hash % NUMBERS];
};

/** The entries written about this player so far, with the season in which the reader saw each of them */
export function introductionsOf(desk: StoryDesk, player: string): Array<{ at: number; season?: number }> {
  const [high, low] = ledgerName(player);
  return ledgerOf(desk)
    .filter((row) => row[0] === high && row[1] === low)
    .map(([, , at, page]) => ({ at, ...(page < PAGE_FROM ? { season: page } : {}) }));
}

/**
 * Before a new page is written: was the young player of the last one on it? When bigger news took his place, nobody
 * has read about him, and his entry is unused again.
 */
export function confirmIntroductions(desk: StoryDesk, items: readonly SeasonNewsItem[]): void {
  const { season } = desk;
  if (season === undefined) return;
  const rows = ledgerOf(desk);
  // the pages of an earlier season are gone: what is open there stays open
  const isOpen = (row: Introduction): boolean => row[3] >= pageOf(season, 'league', 0);
  if (!rows.some(isOpen)) return;
  const read = new Set(items.filter((it) => it.topicKey?.startsWith('youth-')).map((it) => pageOf(season, it.competition, it.round)));
  const kept = rows.filter((row) => !isOpen(row) || read.has(row[3]));
  const cut = rows.flatMap((row) => (kept.includes(row) || kept.some((other) => other[2] === row[2]) ? [] : [row[2]]));
  desk.write(YOUTH_LEDGER, kept.flatMap((row) => (isOpen(row) ? [row[0], row[1], row[2], season] : row)));
  if (cut.length > 0) desk.write('yt', desk.usedOf('yt').filter((at) => !cut.includes(at)));
}

export function tellSideStory<K extends SideStoryKind>(
  desk: StoryDesk,
  kind: K,
  ctx: SideStoryContext<K>,
  seed: string,
): { headline: string; body: string; comments: Array<{ text: string; isReply?: boolean }> } | null {
  const bank = SIDE_STORIES[kind] as unknown as ReadonlyArray<StoryArticle<SideStoryContext<K>>>;
  const player = kind === 'yt' ? (ctx as YouthElsewhereContext).player : undefined;
  // a player the reader has met gets other words, best of all those that say so
  const met = player === undefined ? [] : introductionsOf(desk, player);
  const isKnown = met.some((intro) => intro.season !== undefined && intro.season < (desk.season ?? 0));
  const now: SideStoryContext<K> = isKnown ? { ...ctx, told: true } : ctx;
  const entry = desk.take(
    kind,
    bank,
    (e) => (!e.fits || e.fits(now)) && !met.some((intro) => bank[intro.at] === e),
    `${seed}-${kind}`,
    restOf(bank),
    gradeWith(desk, now),
    isKnown ? (e) => e.fits?.(ctx) === false : isGuarded,
  );
  if (!entry) return null;
  if (player !== undefined && desk.season !== undefined) {
    const { comp, round } = ctx as YouthElsewhereContext;
    desk.write(YOUTH_LEDGER, [...desk.usedOf(YOUTH_LEDGER), ...ledgerName(player), bank.indexOf(entry), pageOf(desk.season, comp, round)]);
  }
  return { headline: entry.headline(now), body: entry.body(now), comments: desk.settle(entry.comments?.(now) ?? []) };
}

export function tellSidePost<K extends SidePostKind>(
  desk: StoryDesk,
  kind: K,
  ctx: SidePostContext<K>,
  seed: string,
): { title: string; body: string; comments: Array<{ text: string; isReply?: boolean }> } | null {
  const bank = SIDE_POSTS[kind] as unknown as ReadonlyArray<SidePost<SidePostContext<K>>>;
  const entry = desk.take(kind, bank, (e) => !e.fits || e.fits(ctx), `${seed}-${kind}`, restOf(bank), gradePost(desk, ctx));
  if (!entry) return null;
  const told = { title: entry.title(ctx), body: entry.body(ctx), comments: entry.comments(ctx) };
  desk.print(told.title, told.body, ...told.comments.map((line) => line.text));
  return told;
}
