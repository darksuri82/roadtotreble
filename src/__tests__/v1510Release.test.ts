import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { CAMERA_WORLD_GROWTH, PITCH_WORLD_TURF_H, PITCH_WORLD_TURF_W } from '../engine/pitchCameraEngine';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.1.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.1.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.0.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.1.0"')).toBe(isInReleaseWindow('v15.1.0'));
    expect(whatsNewSrc).not.toContain('version="v14.0.1"'); // rolled off with v15.1.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
  });

  it('the pitch is as much wider as the note says, on whole even pixels', () => {
    const grown = Math.round((CAMERA_WORLD_GROWTH - 1) * 100);
    expect(n.sections.flatMap((s) => s.items).join('\n')).toContain(`${grown}%씩 넓어졌습니다`);
    expect([PITCH_WORLD_TURF_W / 1500, PITCH_WORLD_TURF_H / 700].map((v) => Math.round(v * 100) - 100)).toEqual([grown, grown]);
    expect([PITCH_WORLD_TURF_W % 2, PITCH_WORLD_TURF_H % 2]).toEqual([0, 0]);
  });
});
