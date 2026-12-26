import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { PITCH_SPRITE_ACTION_SPECS, PITCH_SPRITE_ART_SCALE } from '../engine/pitchPixelSprites';
import { PLAYER_HAIR_STYLE_IDS } from '../types/appearance';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.0.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.0.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v14.2.1');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.0.0"')).toBe(isInReleaseWindow('v15.0.0'));
    expect(whatsNewSrc).not.toContain('version="v14.0.0"'); // rolled off with v15.0.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
  });

  it('the numbers in the note are the ones of the game', () => {
    const text = n.sections.flatMap((s) => s.items).join('\n') + n.summary;
    expect(text).toContain(`${Object.keys(PITCH_SPRITE_ACTION_SPECS).length}가지 동작`);
    expect(text).toContain(`머리 모양 ${PLAYER_HAIR_STYLE_IDS.length}가지`);
    expect(text).toContain(`${PITCH_SPRITE_ART_SCALE}배 촘촘`);
  });

  it('the guide has the rule, and the old and the new figure are loaded with the popup only', () => {
    const rule = guideSrc.slice(guideSrc.indexOf('name="부딪치는 장면"'), guideSrc.indexOf('name="자동진행"'));
    expect(rule).toContain('[동작 줄이기]');
    expect(rule).toContain('결과에는 영향이 없습니다');
    expect(whatsNewSrc.includes("lazy(() => import('./MatchMotionStrip'))")).toBe(isInReleaseWindow('v15.0.0'));
  });
});
