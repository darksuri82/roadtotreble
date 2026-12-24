import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { SystemGuideModal } from '../components/guide/SystemGuideModal';
import { ERA_BEST_XI_DREAM_TEAMS, HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { MASTERY_CATEGORIES, MASTERY_DEFINITIONS } from '../data/masteryCodex';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { TOURNEY_CURRENT_CLUB_COUNT, TOURNEY_THEMES } from '../data/tournamentThemes';
import { ERA_CORRECTION, HISTORICAL_CORRECTION } from '../engine/mixedTournamentEngine';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v14.0.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v14.0.0');
  const n = PATCH_NOTES[idx];
  const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
  const note = lines.join('\n');
  const count = (kind: string) => MASTERY_DEFINITIONS.filter((m) => m.reward?.kind === kind).length;

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v13.3.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v14.0.0"')).toBe(isInReleaseWindow('v14.0.0'));
    expect(whatsNewSrc).not.toContain('version="v12.91.0"'); // rolled off with v14.0.0
    // the title screen loads this window at once; the tournament screens must stay out of it
    expect(whatsNewSrc).not.toMatch(/from '[^']*(?:tourney|mixedTournament)[^']*'/);
  });

  it('the note is written for players and counts everything right', () => {
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
    expect(note).toContain(
      `현역 ${TOURNEY_CURRENT_CLUB_COUNT}팀, 역대 ${HISTORICAL_BENCHMARK_TEAMS.length}팀, 연도별 베스트 11 여섯 팀`,
    );
    expect(ERA_BEST_XI_DREAM_TEAMS).toHaveLength(6);
    expect(note).toContain(`${TOURNEY_THEMES.length}가지가 돌아갑니다`);
    for (const name of ['세기의 혼합전', '트레블 왕조 대전', '언더독 컵', '짠물 수비전']) {
      expect(TOURNEY_THEMES.some((t) => t.name === name)).toBe(true);
      expect(note).toContain(name);
    }
    expect(note).toContain(`**${MASTERY_DEFINITIONS.length}가지 목표**`);
    for (const c of MASTERY_CATEGORIES) expect(MASTERY_DEFINITIONS.filter((m) => m.category === c.id)).toHaveLength(6);
    expect(note).toContain(`감독 의상 ${count('outfit')}벌, 잔디 무늬 ${count('mow')}종, 트로피함 ${count('cabinet')}종, 장식품 ${count('relic')}개`);
    expect(note).toContain(`**꾸미기 보상 ${count('outfit') + count('mow') + count('cabinet') + count('relic')}가지**`);
  });

  it('the guide and the tutorial name both and take their numbers from the game', () => {
    const guide = renderToStaticMarkup(
      createElement(SystemGuideModal, { open: true, onClose: () => undefined, initialTab: 'legacy' } as never),
    ).replace(/<[^>]+>/g, '');
    for (const text of [
      '16강 토너먼트',
      '마스터리 도감',
      `수비가 ${HISTORICAL_CORRECTION}, 연도별 베스트 11은 ${ERA_CORRECTION} 낮습니다`,
      `현역 ${TOURNEY_CURRENT_CLUB_COUNT}팀과`,
      `테마 ${TOURNEY_THEMES.length}가지가`,
      `목표 ${MASTERY_DEFINITIONS.length}가지를`,
    ]) {
      expect(guide).toContain(text);
    }
    expect(tutorialSrc).toContain('16강 토너먼트');
    expect(tutorialSrc).toContain('마스터리 도감');
  });
});
