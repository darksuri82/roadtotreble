import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import clubGuideSrc from '../components/guide/GuideClubTierSection.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import * as newsTemplates from '../data/newsTemplates';
import { EUROPE_ARTICLES } from '../data/news/europeArticles';
import { ANALYST_COMMENTS, FAN_COMMENTS, MEME_COMMENTS, RIVAL_COMMENTS } from '../data/news/matchComments';
import { MATCH_POSTS } from '../data/news/matchPosts';
import { NON_WIN_ARTICLES } from '../data/news/nonWinArticles';
import { PREVIEW_ARTICLES } from '../data/news/previewArticles';
import { QUOTE_ARTICLES } from '../data/news/quoteArticles';
import { QUOTE_POSTS } from '../data/news/quotePosts';
import { RIVALRY_ARTICLES } from '../data/news/rivalryArticles';
import * as sideStories from '../data/news/sideStories';
import { SPECIAL_POSTS } from '../data/news/specialPosts';
import { WIN_ARTICLES } from '../data/news/winArticles';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { STORY_SEASON_CAP } from '../engine/narrativePhoneEngine';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v13.1.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v13.1.0');
  const n = PATCH_NOTES[idx];
  const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v13.0.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v13.1.0"')).toBe(isInReleaseWindow('v13.1.0'));
    expect(whatsNewSrc).not.toContain('version="v12.88.0"'); // rolled off with v13.1.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players and does not count more texts than there are', () => {
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`|\{\{/);
    expect(whatsNewSrc).not.toMatch(/'?\{\{(ART|POST|COM|COMREP)/);
    const banks = Object.entries(sideStories as Record<string, unknown>).flatMap(([k, v]) => (Array.isArray(v) ? [[k, v] as const] : []));
    const sideArticles = banks.filter(([k]) => k.endsWith('_STORIES')).reduce((s, [, v]) => s + v.length, 0);
    const sidePosts = banks.filter(([k]) => k.endsWith('_POSTS')).reduce((s, [, v]) => s + v.length, 0);
    const articles =
      WIN_ARTICLES.length + NON_WIN_ARTICLES.length + EUROPE_ARTICLES.length + RIVALRY_ARTICLES.length + PREVIEW_ARTICLES.length + QUOTE_ARTICLES.length + sideArticles;
    const posts = MATCH_POSTS.length + SPECIAL_POSTS.length + QUOTE_POSTS.length + sidePosts;
    const comments = FAN_COMMENTS.length + RIVAL_COMMENTS.length + ANALYST_COMMENTS.length + MEME_COMMENTS.length;
    expect(articles).toBeGreaterThanOrEqual(800);
    expect(posts).toBeGreaterThanOrEqual(340);
    expect(comments).toBeGreaterThanOrEqual(690);
    const said = (re: RegExp) => Number(note.match(re)?.[1].replace(/,/g, ''));
    expect(said(/기사 ([\d,]+)편/)).toBeLessThanOrEqual(articles);
    const pools = Object.values(newsTemplates as Record<string, unknown>).flatMap((v) => (Array.isArray(v) && typeof v[0] === 'object' ? [v] : []));
    expect(said(/커뮤니티 글 ([\d,]+)개/)).toBeLessThanOrEqual(posts + pools.reduce((s, v) => s + v.length, 0));
  });

  it('the guide and the tutorial explain rivals, the new senders and the chronicle', () => {
    expect(note).toContain('한 시즌에 여섯 번까지');
    expect(STORY_SEASON_CAP).toBe(6);
    for (const w of ['신경전', '숙적', '기행록', '옛 제자']) expect(systemGuideSrc).toContain(w);
    for (const w of ['상대 감독', '큰소리', 'PLEDGE_STAKES']) expect(clubGuideSrc).toContain(w);
    for (const w of ['라이벌이 생깁니다', '기행록', 'ChronicleVignette']) expect(tutorialSrc).toContain(w);
  });
});
