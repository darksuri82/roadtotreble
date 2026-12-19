import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';

describe('v12.79.1 manager moment lines', () => {
  it('1) the commentary manager moments carry the order alone, without a command-grade tag', () => {
    const start = liveMatchBroadcastSrc.indexOf('const managerMoments: { minute: number; text: string }[] = [];');
    expect(start).toBeGreaterThan(0);
    const block = liveMatchBroadcastSrc.slice(start, liveMatchBroadcastSrc.indexOf('managerMoments.sort', start) > 0 ? liveMatchBroadcastSrc.indexOf('managerMoments.sort', start) : start + 2400);
    expect(block).not.toContain('managerCommandGrade');
    expect(block).not.toContain('MANAGER_COMMAND_AXIS_LABEL');
    expect(block).not.toContain('motivationTag');
    expect(block).not.toContain('crisisTag');
    expect(block).toContain("text: who ? `${who} 개인 격려` : ENCOURAGEMENT_ORDERS[r.kind].label");
    expect(block).toContain("text: seg.tempo === 'park' ? '잠그기' : '총공세'");
  });

  it('2) patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.79.1');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.79.0');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.79.1"')).toBe(isInReleaseWindow('v12.79.1'));
    expect(whatsNewSrc).not.toContain('version="v12.75.0"'); // rolled off with v12.79.1
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(note).toContain('감독·효과');
  });
});
