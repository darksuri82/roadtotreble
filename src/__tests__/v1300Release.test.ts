import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  V13_DEFEND_IDS,
  V13_DRIBBLE_IDS,
  V13_FIRST_TOUCH_IDS,
  V13_KEEPER_IDS,
  V13_MOTION_IDS,
  V13_PASS_IDS,
  V13_SHOT_IDS,
  V13_STORY_IDS,
} from '../engine/pitchMotionActionIdsV2';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v13.0.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v13.0.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.91.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v13.0.0"')).toBe(isInReleaseWindow('v13.0.0'));
    expect(whatsNewSrc).not.toContain('version="v12.87.0"'); // rolled off with v13.0.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players and its motion counts are the real ones', () => {
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`|\{\{/);
    expect(whatsNewSrc).not.toContain('{{SLIP');
    const counts: Array<[string, number]> = [
      ['퍼스트 터치', V13_FIRST_TOUCH_IDS.length],
      ['드리블', V13_DRIBBLE_IDS.length],
      ['패스와 세트피스', V13_PASS_IDS.length],
      ['슈팅과 공중볼', V13_SHOT_IDS.length],
      ['수비', V13_DEFEND_IDS.length],
      ['골키퍼', V13_KEEPER_IDS.length],
      ['감정과 이야기', V13_STORY_IDS.length],
    ];
    for (const [family, count] of counts) {
      expect(note).toContain(`${family} ${count}종`);
      if (isInReleaseWindow('v13.0.0')) expect(whatsNewSrc).toContain(`'${family.replace(/[와과] /, '·')}', ${count}]`);
    }
    expect(counts.reduce((sum, [, c]) => sum + c, 0)).toBe(V13_MOTION_IDS.length);
    expect(note).toContain(`새 동작 ${V13_MOTION_IDS.length}종`);
  });

  it('the guide and the tutorial explain the trails, the ten yards and the reduced effects', () => {
    for (const w of ['부딪힘 효과', '9.15m', '동작 줄이기', '무회전']) expect(systemGuideSrc).toContain(w);
    for (const w of ['슈팅 궤적', '무회전', '강슛']) expect(tutorialSrc).toContain(w);
  });
});
