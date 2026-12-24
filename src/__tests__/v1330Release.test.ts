import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { TUNNEL_PICTURES } from '../components/common/tunnelPictures/tunnelDesk';
import { CHRONICLE_PICTURES } from '../components/dynasty/chronicle/chronicleDesk';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';
import type { ChronicleCardId } from '../types/chronicle';

describe('v13.3.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v13.3.0');
  const n = PATCH_NOTES[idx];
  const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v13.2.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v13.3.0"')).toBe(isInReleaseWindow('v13.3.0'));
    expect(whatsNewSrc).not.toContain('version="v12.90.0"'); // rolled off with v13.3.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players and counts the pictures right', () => {
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b|`/);
    const cards = Object.values(CHRONICLE_PICTURES).map((set) => Object.keys(set).length);
    const tunnels = Object.values(TUNNEL_PICTURES);
    expect(note).toContain(`기행록 그림 ${cards.reduce((sum, c) => sum + c, 0)}장`);
    expect(note).toContain(`입장 터널 그림 ${tunnels.length}장`);
    for (const count of cards) expect(count).toBeGreaterThanOrEqual(10);
    expect(tunnels.filter((t) => t.story === 'meet')).toHaveLength(10);
  });

  it('every picture shown as a sample exists', () => {
    const samples = [...`${whatsNewSrc}\n${tutorialSrc}`.matchAll(/^ {2}\['([a-z_]+)', '([a-z_]+)', '[^']+'\],$/gm)];
    if (isInReleaseWindow('v13.3.0')) expect(samples.length).toBeGreaterThanOrEqual(9);
    for (const [, card, picture] of samples) expect(CHRONICLE_PICTURES[card as ChronicleCardId]?.[picture], `${card} ${picture}`).toBeTruthy();
    for (const [, id] of (whatsNewSrc.match(/SAMPLE_TUNNELS[^;]*;/)?.[0] ?? '').matchAll(/\['([a-z_]+)', /g)) expect(TUNNEL_PICTURES[id], id).toBeTruthy();
  });
});
