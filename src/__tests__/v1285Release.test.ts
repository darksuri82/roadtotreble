import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { V1285_EMOTES, V1285_MOTION_FAMILIES, V1285_MOTIONS } from '../engine/pitchMotionLibrary';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.85.0 release', () => {
  it('patch notes, the What\'s New window, the guides and the tutorial', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.85.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.84.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.85.0"')).toBe(isInReleaseWindow('v12.85.0'));
    expect(whatsNewSrc).not.toContain('version="v12.81.0"'); // rolled off with v12.85.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);

    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`/);
    for (const w of ['52종', '오버래핑', '박스 마크', '라인 밖', '광고판', '골키퍼', '센터백']) expect(note).toContain(w);
    // the counts in the notes are the registry's own
    expect(V1285_MOTIONS).toHaveLength(52);
    expect(V1285_EMOTES).toHaveLength(18);
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(210);
    const famCounts = Object.values(V1285_MOTION_FAMILIES).map((f) => f.length);
    expect(famCounts).toEqual([7, 8, 5, 14, 8, 5, 5]);
    expect(note).toContain('퍼스트 터치 7종');
    expect(note).toContain('슈팅 14종');
    expect(note).toContain('+18종');

    const sheet = whatsNewSrc.slice(whatsNewSrc.indexOf('version="v12.85.0"'), whatsNewSrc.indexOf("activeTab === 'v12840'"));
    expect(sheet.length).toBeGreaterThan(500);
    expect(sheet).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b/);
    expect(sheet).toContain('퍼스트 터치 7 · 드리블 8 · 몸싸움 5 · 슈팅 14 · 패스 8 · 수비 5 · 골키퍼 5');

    expect(systemGuideSrc).toContain('(v12.85)');
    expect(systemGuideSrc).toContain('퍼스트 터치 7 · 드리블 8 · 몸싸움 5 · 슈팅 14 · 패스 8 · 수비 5 · 골키퍼 5종');
    expect(tutorialSrc).toContain('v12.85');
    expect(tutorialSrc).toContain('실축 동작 52종 · 작은 몸짓 · 오버래핑');
    const tutorialActions = [...tutorialSrc.matchAll(/action: '([a-z_]+)', label: '[^']+', position: '[A-Z]+' \}/g)].map((m) => m[1]);
    for (const a of ['trap_half_turn_open', 'shot_trivela_outside', 'gk_fingertip_post', 'cb_line_push_up']) {
      expect(tutorialActions).toContain(a);
      expect((PITCH_SPRITE_ACTIONS as readonly string[]).includes(a)).toBe(true);
    }
    for (const src of [whatsNewSrc, systemGuideSrc, tutorialSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('transition-all');
    }
  });
});
