import { describe, expect, it } from 'vitest';
import { NEWS_HERO_SCENE_IDS } from '../components/common/NewsHeroVisualSvg';
import { SCENE_META } from '../components/common/PixelEventSceneBanner';
import {
  getHexColorLuminance,
  getManagerAvatarRects,
  guardClubKitContrast,
} from '../components/common/PixelManagerAvatar';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { DYNASTY_EPILOGUE_SCENE_IDS } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { ALL_MANAGER_EVENTS, resolveManagerEventSceneId } from '../data/managerEvents';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  buildDynastyEpilogueChapters,
  containsEpilogueMetaWord,
  type DynastyEpilogueInput,
} from '../engine/dynastyEpilogueEngine';
import type { ManagerEventSceneId } from '../types/condition';
import type { DynastySeasonSnapshot } from '../types/dynasty';
import type { GlobalSquadSnapshotPlayer, SeasonScoreBreakdown } from '../types/legacy';

import dynastyHeroSrc from '../components/common/DynastyHeroBannerSvg.tsx?raw';
import ffpModalSrc from '../components/common/FfpOpeningNoticeModal.tsx?raw';
import newsHeroSrc from '../components/common/NewsHeroVisualSvg.tsx?raw';
import penaltyShootoutSrc from '../components/common/PenaltyShootoutVisual.tsx?raw';
import pixelEventBannerSrc from '../components/common/PixelEventSceneBanner.tsx?raw';
import pixelManagerSrc from '../components/common/PixelManagerAvatar.tsx?raw';
import pixelStatusSrc from '../components/common/PixelStatusIcon.tsx?raw';
import pixelTrophySrc from '../components/common/PixelTrophySvg.tsx?raw';
import trophyCabinetSrc from '../components/common/TrophyCabinetView.tsx?raw';
import dynastyEpilogueSrc from '../components/dynasty/PixelDynastyEpilogueSvg.tsx?raw';
import seasonBridgeSrc from '../components/dynasty/SeasonBridgePixelSceneSvg.tsx?raw';
import trainingGroundSrc from '../components/league/TrainingGroundTab.tsx?raw';
import roadToTrebleHeroSrc from '../components/setup/RoadToTrebleHeroSvg.tsx?raw';
import titleScreenSrc from '../components/setup/TitleScreen.tsx?raw';
import storyPixelSrc from '../components/story/StoryPixelSceneSvg.tsx?raw';

const ALL_14_PIXEL_SOURCES: ReadonlyArray<readonly [string, string]> = [
  ['RoadToTrebleHeroSvg.tsx', roadToTrebleHeroSrc],
  ['DynastyHeroBannerSvg.tsx', dynastyHeroSrc],
  ['PixelManagerAvatar.tsx', pixelManagerSrc],
  ['PixelTrophySvg.tsx', pixelTrophySrc],
  ['TrophyCabinetView.tsx', trophyCabinetSrc],
  ['PixelEventSceneBanner.tsx', pixelEventBannerSrc],
  ['NewsHeroVisualSvg.tsx', newsHeroSrc],
  ['StoryPixelSceneSvg.tsx', storyPixelSrc],
  ['SeasonBridgePixelSceneSvg.tsx', seasonBridgeSrc],
  ['PixelDynastyEpilogueSvg.tsx', dynastyEpilogueSrc],
  ['TrainingGroundTab.tsx', trainingGroundSrc],
  ['FfpOpeningNoticeModal.tsx', ffpModalSrc],
  ['PixelStatusIcon.tsx', pixelStatusSrc],
  ['PenaltyShootoutVisual.tsx', penaltyShootoutSrc],
];

const SCORE = {
  leagueConvertedScore: 2200,
  leagueRankBonus: 800,
  cupBonus: 300,
  uclBonus: 400,
  honorsBonus: 200,
  underdogBonus: 0,
  totalScore: 3900,
  grade: 'S',
} as unknown as SeasonScoreBreakdown;

function makePlayer(overrides: Partial<GlobalSquadSnapshotPlayer> & { id: string; name: string }): GlobalSquadSnapshotPlayer {
  return {
    ovr: 84,
    position: 'MF',
    mainPositions: ['CM'],
    isLegend: false,
    age: 25,
    ...overrides,
  };
}

function makeSnap(n: 1 | 2 | 3, overrides: Partial<DynastySeasonSnapshot> = {}): DynastySeasonSnapshot {
  return {
    seasonNumber: n,
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    finalLeagueRank: 2,
    leaguePoints: 84,
    leagueTotalRounds: 38,
    leagueRecord: '26승 6무 6패',
    cupName: 'FA컵',
    cupResultLabel: '준우승',
    cupWon: false,
    uclResultLabel: '4강',
    uclWon: false,
    isLeagueChampion: false,
    isTreble: false,
    trophies: [],
    teamAvgOvr: 85,
    chemistry: 84,
    seasonScore: SCORE,
    awakenedCountThisSeason: 0,
    topScorerSummary: '루카스 30골',
    completedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('v11.8.4 (1-B-2) pixel scene expansion, 14-component standards & single-line title', () => {
  it('1) News pixel scenes expanded from 15 -> 24 (+9 unique) -> 31 (+7 painted) with zero internal SVG <text>', () => {
    expect(NEWS_HERO_SCENE_IDS.length).toBe(31);
    expect(new Set(NEWS_HERO_SCENE_IDS).size).toBe(31);

    const expectedNew = [
      'derby_clash',
      'hattrick_blitz',
      'gk_heroics',
      'cup_giant_killing',
      'title_race_magic',
      'youth_debut_tunnel',
      'medical_injury_blow',
      'tactical_pressure',
      'ucl_knockout_night',
      'rivalry_tunnel',
      'derby_flares',
      'ex_player_goal',
      'ex_player_wall',
      'rain_late_goal',
      'touchline_feud',
      'press_night',
    ] as const;
    for (const id of expectedNew) {
      expect(NEWS_HERO_SCENE_IDS).toContain(id);
    }

    expect(newsHeroSrc).not.toMatch(/<text[\s>]/);
  });

  it('2) Press/Locker/Commercial event scenes expanded from 22 -> 30 (+8 unique) with zero legacy 160px SVGs', () => {
    expect(Object.keys(SCENE_META).length).toBe(30);

    const mapped = new Set<ManagerEventSceneId>();
    for (const ev of ALL_MANAGER_EVENTS) {
      mapped.add(resolveManagerEventSceneId({ template: ev }));
    }
    expect(mapped.size).toBe(22);

    const expectedNew: ManagerEventSceneId[] = [
      'press_hostile_away',
      'press_night_flash',
      'locker_prematch_tactics',
      'locker_defeat_silence',
      'training_rainy_ground',
      'team_charter_lounge',
      'club_trophy_corridor',
      'fan_open_training',
    ];
    for (const id of expectedNew) {
      expect(SCENE_META[id]).toBeDefined();
      expect(mapped.has(id)).toBe(true);
    }

    expect(pixelEventBannerSrc).not.toContain('viewBox="0 0 160');
  });

  it('3) Dynasty epilogue expanded from 12 -> 18 (+6 unique) with exact integer-grid scales & real-data routing', () => {
    expect(DYNASTY_EPILOGUE_SCENE_IDS.length).toBe(18);
    expect(new Set(DYNASTY_EPILOGUE_SCENE_IDS).size).toBe(18);

    // Every s={...} in PixelDynastyEpilogueSvg maps cleanly to integer pixels under <g transform="scale(2)">
    const sValues = [...dynastyEpilogueSrc.matchAll(/\bs=\{([\d.]+)\}/g)].map((m) => Number(m[1]));
    for (const v of sValues) {
      expect([0.5, 1, 1.5, 2]).toContain(v);
    }

    const vet = makePlayer({ id: 'vet-1', name: '페드로', age: 36, ovr: 84 });
    const youth = makePlayer({ id: 'y-1', name: '유스 신성', age: 19, ovr: 82, isYouthAcademy: true, goals: 9, assists: 7 });

    const input: DynastyEpilogueInput = {
      id: 'dyn-v1184-test',
      clubName: 'FC 아우레아',
      managerName: '알렉스',
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      totalTrophies: 2,
      leagueTitles: 1,
      cupTitles: 1,
      uclTitles: 0,
      trebleCount: 0,
      hasLeagueThreepeat: false,
      hasUclThreepeat: false,
      grade: 'S',
      seasonSnapshots: [
        makeSnap(1, {
          finalLeagueRank: 1,
          isLeagueChampion: true,
          leagueRecord: '31승 7무 0패',
          leaguePoints: 100,
          cupResultLabel: '준우승',
          startersSnapshot: [vet],
          retiredAfterSeasonIds: ['vet-1'],
          epilogueFacts: {
            cupFinalOpponentName: '리버풀',
            cupFinalScore: '1-2',
            cupFinalDecidedBy: 'et',
          },
        }),
        makeSnap(2, {
          finalLeagueRank: 2,
          leaguePoints: 86,
          cupWon: true,
          cupResultLabel: '우승',
          startersSnapshot: [youth],
          topScorerSummary: '루카스 34골',
        }),
        makeSnap(3, {
          finalLeagueRank: 2,
          leaguePoints: 84,
          uclResultLabel: '준우승',
          startersSnapshot: [{ ...youth, ovr: 85 }],
          epilogueFacts: {
            uclFinalOpponentName: '레알 마드리드',
            uclFinalScore: '0-1',
            uclFinalDecidedBy: 'regular',
          },
        }),
      ],
    };

    const chapters = buildDynastyEpilogueChapters(input);
    expect(chapters.length).toBeGreaterThanOrEqual(4);
    expect(chapters.length).toBeLessThanOrEqual(5);
    for (const ch of chapters) {
      expect(DYNASTY_EPILOGUE_SCENE_IDS).toContain(ch.sceneId);
      expect(containsEpilogueMetaWord(ch.title)).toBe(false);
      expect(containsEpilogueMetaWord(ch.caption)).toBe(false);
    }
  });

  it('4) All 14 pixel components enforce crispEdges, zero backdrop-blur, zero CSS zoom, and contrast guard works', () => {
    for (const [name, src] of ALL_14_PIXEL_SOURCES) {
      expect(src, `${name} must use crispEdges`).toMatch(/shapeRendering="crispEdges"|shape-rendering="crispEdges"/);
      expect(src, `${name} must not use backdrop-blur`).not.toContain('backdrop-blur');
      expect(src, `${name} must not use CSS zoom`).not.toMatch(/\bzoom\s*:/);
    }

    // Extreme dark (#05070c) and extreme bright (#ffffff) club kits preserve readable secondary/outline contrast
    const darkGuarded = guardClubKitContrast('#05070c', '#0b0e17');
    expect(getHexColorLuminance(darkGuarded.secondary)).toBeGreaterThan(150);
    expect(darkGuarded.outline).toBe('#141016');

    const brightGuarded = guardClubKitContrast('#ffffff', '#f8fafc');
    expect(getHexColorLuminance(brightGuarded.secondary)).toBeLessThan(120);
    expect(brightGuarded.outline).toBe('#141016');

    // Existing getManagerAvatarRects contract preserved (28x34 grid)
    const mgr = getManagerAvatarRects({
      clubPrimaryColor: '#05070c',
      clubSecondaryColor: '#0a0f18',
      pose: 'default',
    });
    expect(mgr.width).toBe(28);
    expect(mgr.height).toBe(34);
    expect(mgr.rects.length).toBeGreaterThan(40);
  });

  it('5) Single-line ROAD TO TREBLE title lockup and release docs synced to v11.8.4', () => {
    expect(titleScreenSrc).toContain('title-road-word');
    expect(titleScreenSrc).toContain('title-treble-word');
    expect(titleScreenSrc).toContain('whitespace-nowrap');

    expect(CURRENT_APP_VERSION).toBe(PATCH_NOTES[0].version);
    expect(PATCH_NOTES.some((p) => p.version === 'v11.8.4')).toBe(true);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
