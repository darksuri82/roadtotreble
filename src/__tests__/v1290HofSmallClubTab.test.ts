import { describe, expect, it } from 'vitest';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import dynastyPanelSrc from '../components/legacy/DynastyRankingPanel.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v12.90.0 small-club hall of fame tab', () => {
  it('the single-season tab ranks only the small-club records', () => {
    expect(legacyHubSrc).toContain("legacyState.hallOfFame.filter((e) => e.clubTier === 'small')");
    expect(legacyHubSrc).toContain('`스몰클럽 (${smallClubHof.length})`');
    expect(legacyHubSrc).toContain("userEntries: hofFilter === 'small' ? smallClubHof : legacyState.hallOfFame");
    // switching between the two own-record tabs keeps the picked order
    expect(legacyHubSrc).toContain("if (fid !== 'user' && fid !== 'small') setSortBy('score');");
  });

  it('the dynasty archive can be narrowed to small clubs', () => {
    expect(dynastyPanelSrc).toContain("localArchive.filter((d) => d.clubTier === 'small')");
    expect(dynastyPanelSrc).toContain('shownArchive.map((d) =>');
  });

  it('no screen promises that the old global records are still listed', () => {
    for (const src of [guideSrc, legacyHubSrc, whatsNewSrc]) {
      expect(src).not.toContain('이전 규정');
      // its own tab in What's New rolls off after five releases
      if (src !== whatsNewSrc || isInReleaseWindow('v12.90.0')) expect(src).toContain('내 명예의 전당 기록은 그대로입니다');
    }
    const notes = PATCH_NOTES.flatMap((n) => n.sections.flatMap((t) => t.items)).join('\n');
    expect(notes).not.toContain('「이전 규정」으로 표시합니다');
  });

  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.90.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.89.0');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.90.0"')).toBe(isInReleaseWindow('v12.90.0'));
    expect(whatsNewSrc).not.toContain('version="v12.85.0"'); // rolled off with v12.90.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b|`/);
  });
});
