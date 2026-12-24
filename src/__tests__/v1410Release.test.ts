import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import arenaSrc from '../components/tourney/MixedTournamentArena.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { PLAYER_ENCOURAGE_MAX, TEAM_ENCOURAGE_MAX } from '../engine/liveMoraleEngine';
import { MAX_INDIVIDUAL_ROLES, TEAM_STYLE_ALL_AXES } from '../types/tactics';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v14.1.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v14.1.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v14.0.1');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v14.1.0"')).toBe(isInReleaseWindow('v14.1.0'));
    expect(whatsNewSrc).not.toContain('version="v13.1.0"'); // rolled off with v14.1.0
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

  it('the numbers it gives are the game’s, and the guides say the same', () => {
    const text = n.sections.flatMap((s) => s.items).join('\n');
    expect(text).toContain(`개별 역할 ${MAX_INDIVIDUAL_ROLES}명`);
    expect(text).toContain(`팀 전체를 ${TEAM_ENCOURAGE_MAX}번`);
    expect(text).toContain(`한 명씩 ${PLAYER_ENCOURAGE_MAX}번까지`);
    if (isInReleaseWindow('v14.1.0')) {
      expect(whatsNewSrc).toContain(`['개별 역할', '${MAX_INDIVIDUAL_ROLES}명'`);
      expect(whatsNewSrc).toContain(`['팀 스타일', '${TEAM_STYLE_ALL_AXES.length}가지'`);
      expect(whatsNewSrc).toContain(`['격려', '팀 ${TEAM_ENCOURAGE_MAX}·선수 ${PLAYER_ENCOURAGE_MAX}'`);
    }
    expect(guideSrc).toContain('name="토너먼트 전술"');
    expect(arenaSrc).toContain('중심축, 개별 역할, 키커, 팀 스타일은 시즌과 똑같이 쓰고');
  });
});
