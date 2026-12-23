import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { NEWS_PHOTOS } from '../components/common/newsPhotos/photoDesk';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v13.2.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v13.2.0');
  const n = PATCH_NOTES[idx];
  const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v13.1.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v13.2.0"')).toBe(isInReleaseWindow('v13.2.0'));
    expect(whatsNewSrc).not.toContain('version="v12.89.0"'); // rolled off with v13.2.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players and does not promise more pictures than there are', () => {
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b|`/);
    const said = [...`${note}\n${whatsNewSrc}`.matchAll(/그림 (\d+)장|(\d+)장, \d+곳/g)].map((m) => Number(m[1] ?? m[2]));
    expect(said.length).toBeGreaterThan(2);
    for (const count of said) expect(count).toBeLessThanOrEqual(Object.keys(NEWS_PHOTOS).length);
  });
});
