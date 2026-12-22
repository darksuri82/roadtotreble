import { describe, expect, it } from 'vitest';
import officeSrc from '../components/club/ClubOfficePanels.tsx?raw';
import phoneSheetSrc from '../components/phone/ManagerPhoneSheet.tsx?raw';
import priceTalkSrc from '../components/club/PriceTalkPanel.tsx?raw';
import guideTierSrc from '../components/guide/GuideClubTierSection.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import tierPickerSrc from '../components/setup/ClubTierPicker.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { GUIDE_TAB_SECTIONS } from '../components/guide/guideNavigation';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.89.0 release', () => {
  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.89.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.88.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.89.0"')).toBe(isInReleaseWindow('v12.89.0'));
    expect(whatsNewSrc).not.toContain('version="v12.84.0"'); // rolled off with v12.89.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);

    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`/);
    for (const w of ['스몰클럽', '이사회 목표', '스폰서 협상', '친선 경기', '유스 스카우트', '이전 규정', '떠난 선수']) {
      expect(note).toContain(w);
    }
  });

  it('the guide, the tutorial and the setup screen explain the tiers and the club office', () => {
    const ids = GUIDE_TAB_SECTIONS.budget.map((s) => s.id);
    for (const id of ['guide-budget-tier', 'guide-budget-business']) {
      expect(ids).toContain(id);
      expect(guideTierSrc).toContain(`id="${id}"`);
    }
    expect(systemGuideSrc).toContain('<GuideClubTierSection />');
    expect(tutorialSrc).toContain('<ClubTierVisual />');
    expect(tierPickerSrc).toContain('글로벌 랭킹 등록 가능');
    expect(tierPickerSrc).toContain('TIER_RANKING_NOTICE');
    // outdated wording: players the user let go no longer show up as free agents
    for (const src of [seasonDashboardSrc, uclDashboardSrc]) expect(src).not.toContain('방출 선수 즉시 노출');
  });

  it('new screens follow the house style', () => {
    for (const src of [officeSrc, phoneSheetSrc, priceTalkSrc, guideTierSrc, tierPickerSrc, whatsNewSrc, tutorialSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('transition-all');
      expect(src).not.toMatch(/zoom:/);
      expect(src).not.toMatch(/>[^<{]*(\bAI\b|봇|컴퓨터)[^<{]*</);
    }
    // v12.91 the club office is a tab of the phone, which opens in the shared sheet (close button, focus trap)
    expect(phoneSheetSrc).toContain('<BottomSheet');
    expect(phoneSheetSrc).toContain('<ClubOfficePanels');
  });
});
