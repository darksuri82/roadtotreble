import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import squadGrowthTabSrc from '../components/league/SquadGrowthHistoryTab.tsx?raw';
import oppScoutPanelSrc from '../components/league/OpponentRoleScoutPanel.tsx?raw';
import matchDayRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import squadManagerSrc from '../components/league/SquadManagerModal.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import playerDetailSrc from '../components/common/PlayerDetailModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { OpponentRoleScoutPanel } from '../components/league/OpponentRoleScoutPanel';
import { PlayerGrowthDetailPanel, SquadGrowthHistoryTab } from '../components/league/SquadGrowthHistoryTab';
import { WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  type AiPlayerTacticsPlan,
  AI_ROLE_IMPACT_BASE,
  buildOpponentRoleScoutReport,
  getAiRoleImpactScale,
  getAiRoleProficiencyPct,
} from '../engine/aiPlayerTacticsEngine';
import {
  evaluatePostMatchAwakening,
  FOCUSED_DEV_BALANCED_PAIR_TIER_MULT,
  FOCUSED_DEV_FULL_RESONANCE_TIER_MULT,
  HOMEGROWN_FOCUSED_DEV_ACCEL_MULT,
  HOMEGROWN_FOCUSED_DEV_ACCEL_PCT,
} from '../engine/awakeningEngine';
import {
  appendPlayerGrowthLog,
  buildSquadGrowthOverview,
  buildYouthOrSeasonGrowthEntry,
  countGrowthEntriesAfter,
  getGrowthEntrySortKey,
  GROWTH_LOG_MAX_ENTRIES,
  mergeGrowthLogs,
  resolvePlayerGrowthSummary,
  stampAwakeningGrowthLog,
} from '../engine/growthLogEngine';
import { calculateTeamRatings } from '../engine/chemistryEngine';
import { buildAiClubRoster, getLeagueById, getWeakestClub } from '../engine/dataLoader';
import {
  AI_CHEM_ORG_BONUS_WEIGHT,
  resolveAiHalftimeSwingMult,
  resolveAiManagerTraitScale,
  resolveAiOrganizationSynergyLift,
  simulateMatch,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import { generateDoubleRoundRobin } from '../engine/scheduleEngine';
import {
  applyRoundResults,
  createInitialPlayerStatsMap,
  createInitialStandings,
  getUserRank,
} from '../engine/standingsEngine';
import {
  computePostMatchRoleGrowth,
  ROLE_DEV_PROGRESS_THRESHOLD,
  ROLE_MASTERY_MIN_MATCHES,
  ROLE_MASTERY_POINTS_TARGET,
  ROLE_MASTERY_POINTS_TARGET_YOUTH,
} from '../engine/roleDevelopmentEngine';
import {
  evaluateHomegrownYouthMatchExp,
  generateOpeningAcademyYouth,
  HOMEGROWN_TRAINING_SPEED_MULT,
  YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN,
  YOUTH_MATCH_EXP_THRESHOLD,
} from '../engine/youthAcademyEngine';
import type { FormationId, PlayerSlotSynergy } from '../types/game';
import type { Club, MatchResult, PlayerSeasonStats } from '../types/league';
import type {
  Player,
  PlayerAttributes,
  PlayerGrowthLogEntry,
  PlaystyleId,
  Position,
  SubPosition,
} from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  type PlayerRoleId,
  type PlayerTacticsConfig,
} from '../types/tactics';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE } from './releaseWindow';

// ============================================================================
// Fixtures
// ============================================================================

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePlayer(o: {
  id: string;
  name?: string;
  position: Position;
  subPosition: SubPosition;
  ovr?: number;
  age?: number;
  playstyles?: PlaystyleId[];
  attrs?: Partial<PlayerAttributes>;
  isHomegrownYouth?: boolean;
}): Player {
  const ovr = o.ovr ?? 82;
  const attrs: PlayerAttributes = {
    sho: o.attrs?.sho ?? 76,
    pas: o.attrs?.pas ?? 78,
    cro: o.attrs?.cro ?? 75,
    dri: o.attrs?.dri ?? 78,
    aer: o.attrs?.aer ?? 75,
    def: o.attrs?.def ?? 76,
    phy: o.attrs?.phy ?? 78,
    ...(o.position === 'GK' ? { gk: { div: 82, han: 81, ref: 83, kic: 78, pos: 82 } } : {}),
  };
  return {
    id: o.id,
    name: o.name ?? o.id,
    club: 'Test FC',
    leagueId: 'epl',
    nationality: 'Spain',
    nationalityCode: 'ES',
    position: o.position,
    mainPositions: [o.subPosition],
    secondaryPositions: [],
    ovr,
    att: ovr,
    mid: ovr,
    def: ovr,
    stamina: 85,
    scoutNote: 'Test player',
    age: o.age ?? 24,
    playstyles: o.playstyles ?? [],
    isLegend: false,
    attrs,
    ...(o.isHomegrownYouth ? { isHomegrownYouth: true } : {}),
  };
}

function buildSquad(
  formation: FormationId,
  prefix: string,
  overrides: Record<number, Partial<Parameters<typeof makePlayer>[0]>> = {},
): Player[] {
  return FORMATIONS[formation].slots.map((slot, idx) => {
    const ov = overrides[idx] ?? {};
    return makePlayer({
      id: ov.id ?? `${prefix}-${idx}`,
      name: ov.name ?? `${prefix} ${idx + 1}`,
      position: ov.position ?? slot.position,
      subPosition: ov.subPosition ?? slot.subPosition,
      ovr: ov.ovr ?? 82,
      age: ov.age ?? 24,
      playstyles: ov.playstyles ?? [],
      attrs: ov.attrs,
      isHomegrownYouth: ov.isHomegrownYouth,
    });
  });
}

function makeConfig(
  roles: Array<{ playerId: string; roleId: PlayerRoleId }>,
  focalPoint: PlayerTacticsConfig['focalPoint'] = null,
): PlayerTacticsConfig {
  return { ...createDefaultPlayerTacticsConfig(), individualRoles: roles, focalPoint };
}

function makePlan(config: PlayerTacticsConfig, managerOvr = 88): AiPlayerTacticsPlan {
  return {
    config,
    roleFamiliarity: {},
    proficiencyPct: getAiRoleProficiencyPct(managerOvr),
    roleImpactScale: getAiRoleImpactScale(managerOvr),
    tier: 'strong',
  };
}

const UI_TEXT_SOURCES: Record<string, string> = {
  SquadGrowthHistoryTab: squadGrowthTabSrc,
  OpponentRoleScoutPanel: oppScoutPanelSrc,
};

// ============================================================================
// 1. Growth log
// ============================================================================

describe('v12.43.0 growth log: accumulation, merge and legacy backfill', () => {
  it('1. role growth stamps role_stat + playstyle_unlock entries with season/match order and never mutates inputs', () => {
    let squad: (Player | null)[] = buildSquad('4-3-3', 'gl', {
      5: { id: 'reg-ok', name: 'Maestro', age: 23, ovr: 83, playstyles: ['box_to_box'] },
    });
    const original = squad[5]!;
    const cfg = makeConfig([{ playerId: 'reg-ok', roleId: 'regista' }]);
    const starterIds = new Set(squad.map((p) => p!.id));
    let unlocks = 0;
    for (let r = 1; r <= 12; r += 1) {
      const res = computePostMatchRoleGrowth({
        starters: squad,
        bench: [],
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
        playerTactics: cfg,
        starterIds,
        minutesByPlayerId: { 'reg-ok': 90 },
        ratingsByPlayerId: { 'reg-ok': 7.5 },
        goalsByPlayerId: {},
        assistsByPlayerId: { 'reg-ok': 1 },
        momPlayerId: r <= 2 ? 'reg-ok' : null,
        cleanSheet: true,
        round: r,
        competition: 'league',
        seasonNumber: 2,
        matchIndex: 100 + r,
      });
      squad = res.starters;
      unlocks += res.playstyleUnlocks.length;
    }
    expect(unlocks).toBe(1);
    expect(original.growthLog).toBeUndefined();

    const reg = squad[5]!;
    const log = reg.growthLog ?? [];
    const statEntries = log.filter((e) => e.kind === 'role_stat');
    const unlockEntries = log.filter((e) => e.kind === 'playstyle_unlock');
    expect(statEntries.length).toBeGreaterThanOrEqual(1);
    expect(statEntries.length).toBe(reg.roleDev!.careerStatGains);
    for (const e of statEntries) {
      expect(e.season).toBe(2);
      expect(e.phase).toBe('in_season');
      expect(e.matchIndex).toBeGreaterThan(100);
      expect(e.roleLabel).toBeTruthy();
      expect(e.statDeltas![0].after).toBe(e.statDeltas![0].before + 1);
    }
    expect(unlockEntries).toHaveLength(1);
    expect(unlockEntries[0].id).toBe('gl-ps-reg-ok-deep_playmaker');
    expect(unlockEntries[0].playstyleId).toBe('deep_playmaker');
    expect(unlockEntries[0].avgRating).toBeGreaterThanOrEqual(7.1);
    // chronological ascending
    const keys = log.map(getGrowthEntrySortKey);
    expect([...keys].sort((a, b) => a - b)).toEqual(keys);

    const summary = resolvePlayerGrowthSummary(reg, { currentSeason: 2 });
    expect(summary.roleStatGain).toBe(reg.roleDev!.careerStatGains);
    expect(summary.unlocks).toHaveLength(1);
    expect(summary.hasLegacy).toBe(false);
  });

  it('2. homegrown real-match growth logs a youth_or_season entry once the 6.5 EXP step lands', () => {
    const batch = generateOpeningAcademyYouth({
      leagueId: 'epl',
      userClubName: '성장 기록 FC',
      excludeIds: new Set<string>(),
      managerTraitId: MANAGER_TRAIT_LIST[0].id,
      rng: makeSeededRng(43),
    });
    const youth: Player = {
      ...batch.find((p) => p.position === 'FW')!,
      ovr: 72,
      att: 73,
      academyInitialOvr: 72,
      youthMatchExp: 6.0,
      youthInSeasonOvrGain: 0,
    };
    const res = evaluateHomegrownYouthMatchExp({
      starters: [youth],
      bench: [],
      starterIds: new Set([youth.id]),
      minutesByPlayerId: { [youth.id]: 90 },
      ratingsByPlayerId: { [youth.id]: 7.0 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      round: 9,
      competition: 'league',
      seasonNumber: 1,
      matchIndex: 11,
    });
    const next = res.updatedPlayersById[youth.id];
    expect(next.ovr).toBe(73);
    const entries = (next.growthLog ?? []).filter((e) => e.kind === 'youth_or_season');
    expect(entries).toHaveLength(1);
    expect(entries[0].source).toBe('youth_match');
    expect(entries[0].ovrBefore).toBe(72);
    expect(entries[0].ovrAfter).toBe(73);
    expect(entries[0].matchIndex).toBe(11);
    expect(youth.growthLog).toBeUndefined();
  });

  it('3. merge dedupes by id, keeps chronological order and the newest 40 entries', () => {
    const make = (i: number): PlayerGrowthLogEntry =>
      buildYouthOrSeasonGrowthEntry({
        id: `gl-t-${i}`,
        season: 1,
        round: i,
        matchIndex: i,
        phase: 'in_season',
        source: 'youth_match',
        ovrBefore: 70,
        ovrAfter: 71,
      });
    const first = Array.from({ length: 30 }, (_, i) => make(i + 1));
    const second = Array.from({ length: 30 }, (_, i) => make(i + 16)); // 15 overlap
    const merged = mergeGrowthLogs(first, second)!;
    expect(GROWTH_LOG_MAX_ENTRIES).toBe(40);
    expect(merged).toHaveLength(40);
    expect(new Set(merged.map((e) => e.id)).size).toBe(40);
    expect(merged[0].id).toBe('gl-t-6');
    expect(merged[39].id).toBe('gl-t-45');

    const p = { ...makePlayer({ id: 'm', position: 'MF', subPosition: 'CM' }), growthLog: merged };
    expect(appendPlayerGrowthLog(p, [make(45)])).toBe(p); // nothing new → same object
    expect(appendPlayerGrowthLog(p, [make(46)]).growthLog!.at(-1)!.id).toBe('gl-t-46');
    expect(mergeGrowthLogs(undefined, [])).toBeUndefined();
  });

  it('4. old saves are backfilled from roleDev, awakening and season events without touching the player', () => {
    const legacy: Player = {
      ...makePlayer({ id: 'old', position: 'MF', subPosition: 'CDM', ovr: 84, attrs: { pas: 82 } }),
      awakening: {
        originalOvr: 80,
        ovrGain: 4,
        round: 14,
        competition: 'league',
        statDeltas: [{ key: 'PAS', label: '패스', before: 79, after: 82 }],
      },
      roleDev: {
        progress: 1.2,
        seasonStatGains: 2,
        seasonStatGainsByKey: { pas: 2 },
        careerStatGains: 5,
        seasonOvrGain: 0,
        unlockedPlaystylesCount: 1,
        unlockedPlaystyles: ['deep_playmaker'],
        masteryByRole: {
          regista: {
            matches: 14,
            qualityPoints: 15,
            ratingSum: 14 * 7.3,
            goals: 1,
            assists: 4,
            cleanSheets: 5,
            momCount: 1,
            highRating75Count: 4,
            highRating74Count: 6,
            highRating73Count: 8,
          },
        },
      },
    };
    const snapshot = JSON.stringify(legacy);
    const summary = resolvePlayerGrowthSummary(legacy, {
      currentSeason: 2,
      youthMatchGrowthEvents: [],
      academyGrowthEvents: [],
    });
    expect(JSON.stringify(legacy)).toBe(snapshot);
    expect(legacy.growthLog).toBeUndefined();
    expect(summary.hasLegacy).toBe(true);
    expect(summary.awakening?.ovrBefore).toBe(80);
    expect(summary.awakening?.ovrAfter).toBe(84);
    expect(summary.unlocks).toHaveLength(1);
    expect(summary.unlocks[0].roleLabel).toBeTruthy();
    expect(summary.unlocks[0].avgRating).toBeCloseTo(7.3, 2);
    expect(summary.roleStatGain).toBe(5);
    // season entry for PAS (+2) + career remainder (+3)
    expect(summary.entries.some((e) => e.id === 'gl-legacy-rs-s2-old-pas')).toBe(true);
    expect(summary.entries.find((e) => e.id === 'gl-legacy-rs-career-old')?.gainCount).toBe(3);

    // A stamped awakening is not duplicated by the backfill
    const stamped = stampAwakeningGrowthLog(legacy, 2);
    expect(stamped.growthLog!.filter((e) => e.kind === 'awakening')).toHaveLength(1);
    expect(stampAwakeningGrowthLog(stamped, 2)).toBe(stamped);
    expect(
      resolvePlayerGrowthSummary(stamped, { currentSeason: 2 }).entries.filter((e) => e.kind === 'awakening'),
    ).toHaveLength(1);

    // Legacy-only feeds never light the "new" badge
    const overview = buildSquadGrowthOverview([legacy, null, legacy], { currentSeason: 2 });
    expect(overview.summaries).toHaveLength(1);
    expect(overview.awakenedCount).toBe(1);
    expect(overview.unlockedStyleCount).toBe(1);
    expect(countGrowthEntriesAfter(overview.feed, 0)).toBe(0);
  });

  it('5. the squad tab and player subtab render their summary, filters and cards', () => {
    const grown: Player = {
      ...makePlayer({ id: 'g1', name: '성장 선수', position: 'MF', subPosition: 'CM', ovr: 81 }),
      academyInitialOvr: 78,
      growthLog: [
        {
          id: 'gl-rs-s1-league-r3-g1-pas-79',
          kind: 'role_stat',
          season: 1,
          round: 3,
          matchIndex: 3,
          competition: 'league',
          phase: 'in_season',
          roleLabel: '레지스타',
          ovrBefore: 80,
          ovrAfter: 80,
          statDeltas: [{ key: 'PAS', label: 'PAS', before: 78, after: 79 }],
        },
        {
          id: 'gl-ps-g1-deep_playmaker',
          kind: 'playstyle_unlock',
          season: 1,
          round: 12,
          matchIndex: 12,
          competition: 'league',
          phase: 'in_season',
          roleLabel: '레지스타',
          playstyleId: 'deep_playmaker',
          playstyleName: '후방조율',
          avgRating: 7.32,
        },
      ],
    };
    const overview = buildSquadGrowthOverview([grown], { currentSeason: 1 });
    expect(overview.totalStatGain).toBe(1);
    expect(countGrowthEntriesAfter(overview.feed, 0)).toBe(2);
    const html = renderToStaticMarkup(
      createElement(SquadGrowthHistoryTab, {
        overview,
        starters: [grown],
        playerTactics: makeConfig([{ playerId: 'g1', roleId: 'regista' }]),
        focusedPlayerIds: [],
        awakeningPremonitions: {},
        awakeningProgressByPlayerId: {},
        onInspectPlayer: () => undefined,
      }),
    );
    for (const text of ['전체', '능력치 성장', '스타일 해금', '각성', '쌓인 능력치 성장', '해금 스타일', '성장 선수']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('후방조율');

    const detail = renderToStaticMarkup(createElement(PlayerGrowthDetailPanel, { player: grown, ctx: {} }));
    expect(detail).toContain('OVR 변화');
    expect(detail).toContain('후방조율');
  });
});

// ============================================================================
// 2. Opponent role tab
// ============================================================================

describe('v12.43.0 match preview: opposing player roles', () => {
  const opp = buildSquad('4-3-3', 'opp', {
    6: { id: 'opp-cm', name: '상대 10번', ovr: 86, attrs: { pas: 86, dri: 85, sho: 80 } },
    9: { id: 'opp-st', name: '상대 9번', ovr: 87, attrs: { sho: 88, phy: 82 } },
  });
  const mine = buildSquad('4-3-3', 'me', {
    5: { id: 'me-dm', name: '우리 6번', ovr: 83, attrs: { def: 84, phy: 83, pas: 76 } },
  });
  const plan = makePlan(
    makeConfig([{ playerId: 'opp-cm', roleId: 'free_roam_10' }], { playerId: 'opp-st', mode: 'finish' }),
    90,
  );
  const baseParams = {
    plan,
    oppStarters: opp,
    oppFormation: '4-3-3' as FormationId,
    oppTactic: 'possession' as const,
    oppManagerTraitId: null,
    myStarters: mine,
    myFormation: '4-3-3' as FormationId,
    myManagerTraitId: null,
  };

  it('6. unanswered roles recommend a counter; assigning it flips the card to countered', () => {
    const open = buildOpponentRoleScoutReport({ ...baseParams, myPlayerTactics: makeConfig([]) });
    expect(open.items).toHaveLength(2);
    const role = open.items.find((i) => i.kind === 'role')!;
    const focal = open.items.find((i) => i.kind === 'focal')!;
    expect(role.roleId).toBe('free_roam_10');
    expect(role.status).toBe('unanswered');
    expect(role.recommendedRoleIds[0]).toBe('ball_winner_anchor');
    expect(role.recommendedPlayerId).toBe('me-dm');
    expect(role.keyStats.length).toBeGreaterThanOrEqual(2);
    expect(role.keyStats.length).toBeLessThanOrEqual(3);
    expect(['S', 'A', 'B', 'C', 'D']).toContain(role.grade);
    expect(focal.status).toBe('unanswered');
    expect(open.counteredCount).toBe(0);
    expect(open.exposedCount).toBe(2);
    expect(open.proficiencyPct).toBe(getAiRoleProficiencyPct(90));

    const answered = buildOpponentRoleScoutReport({
      ...baseParams,
      myPlayerTactics: makeConfig([{ playerId: 'me-dm', roleId: 'ball_winner_anchor' }]),
    });
    expect(answered.items.every((i) => i.status === 'countered')).toBe(true);
    expect(answered.counteredCount).toBe(2);
    expect(answered.exposedCount).toBe(0);
    const answeredRole = answered.items.find((i) => i.kind === 'role')!;
    expect(answeredRole.myPlayerId).toBe('me-dm');
    expect(answeredRole.myRoleId).toBe('ball_winner_anchor');
    expect(answeredRole.counterDelta).toBeGreaterThan(0);
    expect(answeredRole.recommendedPlayerId).toBeNull();

    // The reverse matchup is flagged (regista loses to mezzala → our regista vs their mezzala)
    const reverse = buildOpponentRoleScoutReport({
      ...baseParams,
      plan: makePlan(makeConfig([{ playerId: 'opp-cm', roleId: 'mezzala' }])),
      myPlayerTactics: makeConfig([{ playerId: 'me-dm', roleId: 'regista' }]),
    });
    expect(reverse.items[0].status).toBe('reverse');
    expect(reverse.exposedCount).toBe(1);
  });

  it('7. the panel renders cards and the counter button; the tab hides in blind and isolated previews', () => {
    const report = buildOpponentRoleScoutReport({ ...baseParams, myPlayerTactics: makeConfig([]) });
    const html = renderToStaticMarkup(
      createElement(OpponentRoleScoutPanel, { report, locked: false, onCounterSetup: () => undefined }),
    );
    expect(html).toContain('상대 감독 역할 호흡');
    expect(html).toContain('대응 필요');
    expect(html).toContain('상대 10번');
    expect(html).toContain('추천: '); // v12.88 "추천: <player> · <role>" (was 추천 카운터: …)
    expect(html).toContain('카운터 설정');
    const locked = renderToStaticMarkup(
      createElement(OpponentRoleScoutPanel, { report, locked: true, onCounterSetup: () => undefined }),
    );
    expect(locked).not.toContain('카운터 설정');

    expect(matchDayRoomSrc).toContain('match-preview-opp-roles-tab-btn');
    expect(matchDayRoomSrc).toContain('상대 선수별 역할');
    // v14.1 an isolated room shows them only when it is handed the plan (the tournament)
    expect(matchDayRoomSrc).toContain('const hidesPlans = isolateFromGameContext && !opponentRolePlan;');
    expect(matchDayRoomSrc).toMatch(/blindOpponentStatus\s*\|\|\s*hidesPlans/);
    expect(matchDayRoomSrc).toContain('buildOpponentRoleScoutReport');
    expect(matchDayRoomSrc).toContain('setRolePickerPlayerId');
  });
});

// ============================================================================
// 3. Pace & opposing strength
// ============================================================================

function makeSynergy(playerId: string, lineCount: number, slotIndex = 6): PlayerSlotSynergy {
  const neighborBonus = lineCount >= 8 ? 3 : lineCount >= 4 ? 2 : lineCount >= 2 ? 1 : 0;
  return {
    slotIndex,
    playerId,
    neighborBonus,
    managerBonus: 1,
    totalBonus: neighborBonus + 1,
    lineCount,
    baseEffectiveOvr: 80,
    effectiveOvrWithSynergy: 80 + neighborBonus + 1,
    reasons: [],
  };
}

function makeStats(player: Player, appearances: number, avgRating: number): PlayerSeasonStats {
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: USER_CLUB_ID,
    teamName: 'Test FC',
    teamShortName: 'TFC',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    isLegend: false,
    position: player.position,
    mainPositions: player.mainPositions,
    ovr: player.ovr,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals: 0,
    assists: 0,
    xgSum: 0,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: appearances * avgRating,
    avgRating,
    positionCounts: { CM: appearances },
  };
}

function oneFocusedMatchProgress(isHomegrown: boolean): number {
  const p: Player = {
    ...makePlayer({ id: isHomegrown ? 'fy' : 'fn', position: 'MF', subPosition: 'CM', ovr: 80 }),
    playstyles: ['box_to_box'],
    ...(isHomegrown ? { isHomegrownYouth: true, isYouthAcademy: true } : {}),
  };
  const starters: (Player | null)[] = Array(11).fill(null);
  starters[6] = p;
  const res = evaluatePostMatchAwakening({
    starters,
    bench: [],
    formation: '4-3-3',
    matchPlayedNumber: 3,
    round: 3,
    competition: 'league',
    ratingsByPlayerId: { [p.id]: 7.2 },
    goalsByPlayerId: {},
    assistsByPlayerId: {},
    minutesByPlayerId: { [p.id]: 90 },
    cleanSheet: false,
    allPlayerStats: { [p.id]: makeStats(p, 3, 7.2) },
    slotSynergies: { 6: makeSynergy(p.id, 4, 6) },
    managerTraitId: 'midfield_maestro',
    focusedPlayerIds: [p.id],
    awakeningProgressByPlayerId: {},
    rng: () => 0.5,
  });
  return res.nextProgressByPlayerId?.[p.id] ?? 0;
}

describe('v12.43.0 pace and opposing strength', () => {
  it('8. development slows for everyone while the homegrown +30% ratio and prospect ratio stay', () => {
    expect(ROLE_DEV_PROGRESS_THRESHOLD).toBe(5.5);
    expect(ROLE_MASTERY_MIN_MATCHES).toBe(11);
    expect(ROLE_MASTERY_POINTS_TARGET).toBe(13.5);
    // prospect target keeps the old 12.0 : 10.0 ratio
    expect(ROLE_MASTERY_POINTS_TARGET / ROLE_MASTERY_POINTS_TARGET_YOUTH).toBeCloseTo(12 / 10, 6);
    expect(YOUTH_MATCH_EXP_THRESHOLD).toBe(6.5);
    expect(YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN).toBe(4);
    expect(FOCUSED_DEV_FULL_RESONANCE_TIER_MULT).toBe(0.98);
    expect(FOCUSED_DEV_BALANCED_PAIR_TIER_MULT).toBe(0.45);
    expect(HOMEGROWN_FOCUSED_DEV_ACCEL_MULT).toBe(1.3);
    expect(HOMEGROWN_TRAINING_SPEED_MULT).toBe(1.3);

    const normal = oneFocusedMatchProgress(false);
    const youth = oneFocusedMatchProgress(true);
    expect(normal).toBeGreaterThan(0);
    expect(youth / normal).toBeGreaterThan(1.27);
    expect(youth / normal).toBeLessThan(1.33);
  });

  it('9. opposing role impact, manager trait expression, halftime swing and cohesion are a notch firmer', () => {
    expect(AI_ROLE_IMPACT_BASE).toBe(0.1);
    expect(getAiRoleImpactScale(70)).toBe(0.1);
    expect(getAiRoleImpactScale(92)).toBe(0.24);
    expect(getAiRoleImpactScale(83)).toBeGreaterThan(0.1);
    expect(getAiRoleImpactScale(88)).toBeGreaterThan(getAiRoleImpactScale(83));

    expect(AI_CHEM_ORG_BONUS_WEIGHT).toBe(0.34);
    const low = resolveAiOrganizationSynergyLift(80, 0);
    const mid = resolveAiOrganizationSynergyLift(80, 0.5);
    const top = resolveAiOrganizationSynergyLift(95, 1);
    expect(low).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(low);
    expect(top).toBeGreaterThan(mid);
    expect(top).toBeLessThanOrEqual(0.55);

    expect(resolveAiManagerTraitScale(74)).toBeCloseTo(0.42, 6);
    expect(resolveAiManagerTraitScale(93)).toBeCloseTo(0.89, 6);
    expect(resolveAiHalftimeSwingMult(80)).toBeCloseTo(1.22, 6);
    expect(resolveAiHalftimeSwingMult(85)).toBeCloseTo(1.28, 6);
    expect(resolveAiHalftimeSwingMult(90)).toBeCloseTo(1.36, 6);
  });
});

/** Same synthetic XI as balanceVerification (ratings derived from OVR, no explicit sub-attributes) */
function makeBalanceSquad(avgOvr: number): Player[] {
  const styleBySub: Partial<Record<SubPosition, PlaystyleId>> = {
    GK: 'shot_stopper',
    CB: 'ball_playing_cb',
    LB: 'attacking_wingback',
    RB: 'attacking_wingback',
    CDM: 'deep_playmaker',
    CM: 'box_to_box',
    ST: 'complete_forward',
  };
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => ({
    id: `bal-${avgOvr}-${idx}`,
    name: `점검선수-${idx + 1}`,
    position: slot.position,
    mainPositions: [slot.subPosition],
    secondaryPositions: [],
    ovr: avgOvr,
    nationality: idx % 2 === 0 ? '잉글랜드' : '프랑스',
    nationalityCode: idx % 2 === 0 ? 'GB' : 'FR',
    leagueId: 'epl',
    club: `SyntheticClub-${idx % 4}`,
    att: slot.position === 'FW' ? avgOvr + 1 : slot.position === 'MF' ? avgOvr - 2 : avgOvr - 12,
    mid: slot.position === 'MF' ? avgOvr + 1 : avgOvr - 3,
    def: slot.position === 'DF' || slot.position === 'GK' ? avgOvr + 1 : avgOvr - 14,
    stamina: 84,
    playstyles: [styleBySub[slot.subPosition] ?? 'inverted_winger'],
    scoutNote: '점검 스쿼드',
    isLegend: avgOvr >= 91,
  }));
}

/** EPL basic-ops season run (same synthetic setup as balanceVerification, user side at an even OVR) */
function runEplSeasons(targetOvr: number, seasons: number, seedOffset: number) {
  const epl = getLeagueById('epl');
  const weakest = getWeakestClub(epl);
  const squad = makeBalanceSquad(targetOvr);
  const base = calculateTeamRatings('4-3-3', squad, 50, null);
  const ratings = {
    ...base,
    att: targetOvr,
    mid: targetOvr,
    def: targetOvr,
    ovr: targetOvr,
    effectiveAtt: targetOvr + base.chemistryBonus,
    effectiveMid: targetOvr + base.chemistryBonus,
    effectiveDef: targetOvr + base.chemistryBonus,
  };
  let rankSum = 0;
  let ptsSum = 0;
  for (let s = 0; s < seasons; s += 1) {
    const rng = makeSeededRng(seedOffset + s * 7919);
    const userClub: Club = {
      id: USER_CLUB_ID,
      name: '20시즌 점검 FC',
      shortName: 'CHK',
      primaryColor: '#10b981',
      secondaryColor: '#0f172a',
      formation: '4-3-3',
      defaultTactic: 'balanced',
      att: targetOvr,
      mid: targetOvr,
      def: targetOvr,
      topScorers: ['A', 'B', 'C'],
      isUser: true,
    };
    const clubs = epl.clubs.map((c) => (c.id === weakest.id ? userClub : c));
    const clubsById: Record<string, Club> = {};
    const aiRosters: Record<string, Player[]> = {};
    for (const c of clubs) {
      clubsById[c.id] = c;
      if (c.id !== USER_CLUB_ID) aiRosters[c.id] = buildAiClubRoster(c, 'epl');
    }
    const fixtures = generateDoubleRoundRobin(clubs);
    let standings = createInitialStandings(clubs);
    let stats = createInitialPlayerStatsMap({ clubs, userClub, userSquad: squad, aiRosters });
    for (let round = 1; round <= 38; round += 1) {
      const results: MatchResult[] = fixtures
        .filter((f) => f.round === round)
        .map((fix) =>
          simulateMatch(
            fix,
            clubsById[fix.homeTeamId],
            clubsById[fix.awayTeamId],
            fix.homeTeamId === USER_CLUB_ID ? squad : aiRosters[fix.homeTeamId],
            fix.awayTeamId === USER_CLUB_ID ? squad : aiRosters[fix.awayTeamId],
            {
              userClubId: USER_CLUB_ID,
              starters: squad,
              formation: '4-3-3',
              tactic: 'balanced',
              chemistry: 50,
              ratings,
              managerTraitId: null,
            },
            rng,
          ),
        );
      const applied = applyRoundResults(standings, results, clubsById, stats, USER_CLUB_ID);
      standings = applied.standings;
      stats = applied.allPlayerStats;
    }
    const rank = getUserRank(standings, USER_CLUB_ID);
    rankSum += rank;
    ptsSum += standings[rank - 1].points;
  }
  return { avgRank: rankSum / seasons, avgPoints: ptsSum / seasons };
}

describe('v12.43.0 20-season check (EPL basic ops)', () => {
  it('11. OVR 90 still contends and OVR 79 sits lower-mid after the firmer opposition', () => {
    const top = runEplSeasons(90, 20, 11000);
    const midLow = runEplSeasons(79, 20, 13000);
    // v12.43.0 targets: 90 → 2.0~3.4위 / 75~85점, 79 → 12.5~15.2위 / 38~48점 (bands widened for match randomness)
    expect(top.avgRank).toBeGreaterThanOrEqual(1.2);
    expect(top.avgRank).toBeLessThanOrEqual(3.8);
    expect(top.avgPoints).toBeGreaterThanOrEqual(72);
    expect(top.avgPoints).toBeLessThanOrEqual(92);
    expect(midLow.avgRank).toBeGreaterThanOrEqual(10.5);
    // v12.78 balanced (the side here) lost its edge: against the EPL mix a strong squad read +1.32 goals a match on it,
    // second only to possession (1.36; the rest 1.08-1.28), and now 1.20, mid-pack of the five (1.15-1.29). Three 20-season seed sets
    // for 79 read 15.4 / 16.6 / 16.6 (v12.77 code 14.2 / 13.1 / 15.8) on 38-40 points, so it stays out of the drop
    expect(midLow.avgRank).toBeLessThanOrEqual(17.4);
    expect(midLow.avgPoints).toBeGreaterThanOrEqual(33);
    expect(midLow.avgPoints).toBeLessThanOrEqual(53);
    expect(top.avgRank).toBeLessThan(midLow.avgRank);
  }, 30000);
});

// ============================================================================
// 4. Release & UI guardrails
// ============================================================================

describe('v12.43.0 release and UI guardrails', () => {
  it('12. the new tabs are wired, the sources stay plain, and v12.43.0 stays in the patch notes under v12.48.0 (its popup tab rolled off)', () => {
    for (const [name, src] of Object.entries(UI_TEXT_SOURCES)) {
      expect(src, name).not.toMatch(/backdrop-blur/);
      expect(src, name).not.toMatch(/zoom\s*:/);
      expect(src, name).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
    expect(squadManagerSrc).toContain('squad-growth-tab-btn');
    expect(uclDashboardSrc).toContain('ucl-squad-growth-tab-btn');
    expect(playerDetailSrc).toContain('player-detail-growth-subtab-btn');
    expect(systemGuideSrc).toContain('성장 기록');
    expect(systemGuideSrc).toContain('상대 선수별 역할');

    // v12.54.0 is current; v12.43.0 stays in the patch notes (its tab rolled off the five-tab popup)
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 17].version).toBe('v12.43.0');
    expect(/\bAI\b|봇|컴퓨터/.test(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 11]))).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 17]))).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewSrc)).toBe(false);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc).toContain(`'${RELEASE_RANGE}'`);
    expect(whatsNewSrc).not.toContain("'v12410'");
    expect(whatsNewSrc).not.toContain('version="v12.43.0"');
    expect(whatsNewSrc).not.toContain("'v12400'");
    expect(whatsNewSrc).not.toContain("'v12390'");
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    // homegrown youth keeps "+30%" everywhere it is shown (read off the engine's own number)
    expect(HOMEGROWN_FOCUSED_DEV_ACCEL_PCT).toBe(30);
    expect(tutorialSrc).toContain('+{HOMEGROWN_FOCUSED_DEV_ACCEL_PCT}%');
    expect(tutorialSrc).not.toContain('+22%');
  });
});
