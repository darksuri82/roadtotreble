import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.87.0 release', () => {
  it('patch notes, the What\'s New window, the guides and the tutorial', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.87.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.86.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.87.0"')).toBe(isInReleaseWindow('v12.87.0'));
    expect(whatsNewSrc).not.toContain('version="v12.83.0"'); // rolled off with v12.87.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);

    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`/);
    for (const w of ['연장 전 · 후반', '120분 점수', '스토리 모드', '드림 매치', '멀티 플레이', '문자 중계', '43%', '0.41', '승부차기 점수']) {
      expect(note).toContain(w);
    }

    const sheet = whatsNewSrc.slice(whatsNewSrc.indexOf('version="v12.87.0"'), whatsNewSrc.indexOf("activeTab === 'v12860'"));
    expect(sheet.length).toBeGreaterThan(500);
    expect(sheet).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b/);
    expect(sheet).toContain('경기장에서 일어난 대로');
    expect(sheet).toContain('방장 기록');

    expect(systemGuideSrc).toContain('연장전도 경기장에서 (v12.87)');
    expect(systemGuideSrc).not.toContain('연장전 · 승부차기는 경기 결과 계산을 따릅니다');
    expect(systemGuideSrc).not.toContain('연장전 · 승부차기는 지금처럼 경기 결과 계산을 따릅니다');
    expect(tutorialSrc).toContain('v12.87');
    expect(tutorialSrc).toContain('V1287_PERIODS');
    expect(tutorialSrc).toContain('120&apos; 동점만');
    expect(tutorialSrc).not.toContain("note: '기존 계산'");
    for (const src of [whatsNewSrc, systemGuideSrc, tutorialSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('transition-all');
    }
  });
});
