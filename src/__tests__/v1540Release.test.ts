import { describe, expect, it } from 'vitest';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { MP_LEAGUE_FORCE_AFTER_MS, MP_LEAGUE_WAIT_MAX_MS } from '../types/mpLeague';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.4.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.4.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.3.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.4.0"')).toBe(isInReleaseWindow('v15.4.0'));
    expect(whatsNewSrc).not.toContain('version="v14.2.1"'); // rolled off with v15.4.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players, and its times are the real ones', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
    const { transfer, summary, event, h2h_pre, duel_break } = MP_LEAGUE_WAIT_MAX_MS;
    expect([transfer, summary, event, h2h_pre, duel_break, MP_LEAGUE_FORCE_AFTER_MS]).toEqual([300_000, 120_000, 90_000, 90_000, 180_000, 30_000]);
  });

  it('the guide says what the game does', () => {
    for (const rule of ['서로 기다릴 때', '저장 파일', '각성할 기회가 옵니다', '직접 보지 않는 경기에만']) expect(guideSrc).toContain(rule);
  });
});
