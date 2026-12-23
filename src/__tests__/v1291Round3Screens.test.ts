import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import tacticsRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import oddsSrc from '../components/common/LiveOddsGraphPanel.tsx?raw';
import mpSummarySrc from '../components/multiplayer/league/MpLeagueSeasonSummary.tsx?raw';
import toastSrc from '../components/legacy/AchievementToast.tsx?raw';
import scrollLockSrc from '../hooks/useBodyScrollLock.ts?raw';
import campusSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import epilogueModalSrc from '../components/dynasty/DynastyEpilogueModal.tsx?raw';
import epilogueArtSrc from '../components/dynasty/PixelDynastyEpilogueSvg.tsx?raw';
import { SceneStaging } from '../components/common/pixelEventScenes/SceneStaging';
import { NAME_TAG_HEIGHT, nameTagOffsets, placeNameTags } from '../utils/nameTagLayout';
import marketSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import { keepDotsLeading } from '../utils/numberFormat';
import { PATCH_NOTES } from '../data/patchNotes';
import { EXPOSURE_WARNING_THRESHOLD, getExposureTier, getExposureTierLabel } from '../engine/tacticalAdaptationEngine';

const MODALS = import.meta.glob<string>('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true });

describe('v12.91.0 last recheck · screens', () => {
  it('the achievement notice waits on a phone while a window is open, so 닫기 stays free', () => {
    expect(toastSrc).toContain("const isPhone = useMediaQuery('(max-width: 639px)')");
    expect(toastSrc).toContain('const waiting = noticeShown || (isPhone && modalOpen)');
    // counted by mount and unmount alone: the reset on a phase change must not forget a window that is still up
    expect(scrollLockSrc).toMatch(/countWindow\(1\);\s*return \(\) => \{\s*countWindow\(-1\);/);
    const reset = scrollLockSrc.slice(scrollLockSrc.indexOf('export function resetBodyScrollOnPhaseChange'), scrollLockSrc.indexOf('export function useBodyScrollLock'));
    expect(reset).toContain('activeLockCount = 0');
    expect(reset).not.toContain('openWindowCount');
    // and every window takes that lock
    const open = Object.entries(MODALS).filter(([, src]) => src.includes('modal-backdrop fixed'));
    expect(open.length).toBeGreaterThan(40);
    for (const [file, src] of open) expect(src, file).toMatch(/useBodyScrollLock|ModalBodyLock/);
  });

  it('a big score keeps to one line in the multi summary, and a club is not named twice', () => {
    expect(mpSummarySrc).toMatch(/whitespace-nowrap">\s*\{row\.goalsFor\} : \{row\.goalsAgainst\}/);
    expect(mpSummarySrc).toContain('!stintIds.has(tr.fromClubId)');
  });

  it('the exposure word before a match is the one the guide uses', () => {
    expect(getExposureTierLabel(getExposureTier(EXPOSURE_WARNING_THRESHOLD - 1))).toBe('낮음');
    expect(tacticsRoomSrc).toMatch(/'주의'\s*:\s*'낮음'/);
  });

  it('an unknown odds rank is a dash without a full stop', () => {
    expect(oddsSrc).not.toContain("{item.rank ?? '–'}.");
  });

  it('the patch note tells the monthly award the way it runs: one story per award', () => {
    const news = PATCH_NOTES.find((n) => n.version === 'v12.91.0')!.sections.flatMap((s) => s.items).find((i) => i.startsWith('**뉴스**'))!;
    expect(news).not.toContain('한 시즌에 한 번만');
    expect(news).toContain('되풀이되지 않습니다');
  });
});

describe('v12.91.0 last recheck · pictures', () => {
  it('a name tag stays with its own man: small figures only right under the boots or over the head', () => {
    const row = NAME_TAG_HEIGHT + 1;
    expect(nameTagOffsets(100, 82)).toEqual([0, 82 - row - 100]);
    expect(nameTagOffsets(100, 50)).toEqual([0, row, 50 - row - 100]);
  });

  it('with only places over somebody left, a strict tag is hidden and a loose one still shows', () => {
    const body = { left: 80, right: 120, top: 60, bottom: 160 };
    const tag = { id: 'p', cx: 100, top: 100, width: 40, offsets: [0, -20] };
    expect(placeNameTags([tag], [], [], [body]).get('p')).toBe(0);
    expect(placeNameTags([tag], [], [], [body], true).get('p')).toBeNull();
  });

  it('the door buttons are never under a name tag', () => {
    expect(campusSrc).toMatch(/const doors = world\.map\.portals\.flatMap/);
    expect(campusSrc).toMatch(/\n {10}doors,\n {10}faces,\n {10}bodies,/);
  });

  it('the player who came to the office stands behind the desk, not in the air before the drawers', () => {
    for (const eventId of ['lr_plr_05_bench_unhappy_talk', 'lr_plr_11_captain_leadership']) {
      const draw = (plane: 'back' | 'front') =>
        renderToStaticMarkup(createElement(SceneStaging, { sceneId: 'manager_office', eventId, plane, primary: '#10b981', secondary: '#0f172a' }));
      expect(draw('back')).toContain('data-match-player');
      expect(draw('front')).toBe('');
    }
  });

  it('every footballer in the epilogue is the match sprite, and no record is cut off', () => {
    expect(epilogueArtSrc).not.toContain('kneeler');
    expect(epilogueModalSrc).not.toMatch(/truncate \$\{CHIP_TONE/);
  });
});

describe('v12.91.0 last recheck · market', () => {
  it('the swap preview head wraps instead of running over the OVR', () => {
    expect(marketSrc).toContain('flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[11px]');
    expect(marketSrc).toContain('grid-cols-2 min-[420px]:grid-cols-4');
  });
});

describe('v12.91.0 last recheck · numbers at the end of a line', () => {
  it('a dot starts the next line instead of ending this one', () => {
    expect(keepDotsLeading('분데스리가 2위 · UCL 16강')).toBe('분데스리가 2위 ·\u00A0UCL 16강');
  });
});
