import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import uclTeamsRaw from '../data/uclTeams.json';
import { resolveSeasonBridgeNarrative } from '../components/dynasty/SeasonBridgeStoryModal';
import {
  applyAwakeningToPlayer,
  evaluatePostMatchAwakening,
} from '../engine/awakeningEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
  computeTradeSwapPreview,
} from '../engine/chemistryEngine';
import { generateSeasonEndNewsFeed } from '../engine/newsEngine';
import {
  computeDynastySeasonSquadDiff,
  generateDynastyChronicleStory,
} from '../engine/trophyCabinetEngine';
import {
  rebuildPlayerFromSnapshot,
  serializePlayerForSnapshot,
} from '../services/globalRankingService';
import type { DynastySeasonSnapshot } from '../types/dynasty';
import type { Player } from '../types/player';

const ACTIVE_PLAYERS = activePlayersRaw as Player[];

function makePlayer(overrides: Partial<Player> = {}): Player {
  const ovr = overrides.ovr ?? 82;
  return {
    id: overrides.id ?? 'p-test-1',
    name: overrides.name ?? '테스트 선수',
    position: overrides.position ?? 'MF',
    mainPositions: overrides.mainPositions ?? ['CM'],
    secondaryPositions: overrides.secondaryPositions ?? ['CDM'],
    ovr,
    att: overrides.att ?? ovr,
    mid: overrides.mid ?? ovr,
    def: overrides.def ?? ovr,
    stamina: overrides.stamina ?? 84,
    nationality: overrides.nationality ?? '대한민국',
    nationalityCode: overrides.nationalityCode ?? 'KR',
    club: overrides.club ?? '아스널',
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? [],
    scoutNote: overrides.scoutNote ?? '',
    isLegend: overrides.isLegend ?? false,
    age: overrides.age ?? 24,
    ...overrides,
  };
}

describe('v11.1.0 Dynasty Polish — Core Invariants', () => {
  it('1) stamps awakenedSeasonNumber & preserves exact originalOvr + ovrGain delta', () => {
    const candidate = makePlayer({ id: 'p-rovella', name: '니콜로 로벨라', ovr: 84, age: 25 });
    const awakened = applyAwakeningToPlayer(candidate, {
      originalOvr: 84,
      ovrGain: 5,
      round: 22,
      competition: 'league',
      awakenedSeasonNumber: 1,
      statDeltas: [{ key: 'passing', label: '패스', before: 82, after: 88 }],
    });

    expect(awakened.ovr).toBe(89);
    expect(awakened.awakening?.awakenedSeasonNumber).toBe(1);
    expect(awakened.awakening?.originalOvr).toBe(84);
    expect(awakened.awakening?.ovrGain).toBe(5);

    // Even if offseason growth later changes player.ovr to 90, awakening display delta stays 84 -> 89 (+5)
    const afterOffseason: Player = { ...awakened, ovr: 90, age: 26 };
    const afterOvrAtAwakening =
      afterOffseason.awakening!.originalOvr + afterOffseason.awakening!.ovrGain;
    expect(afterOvrAtAwakening - afterOffseason.awakening!.originalOvr).toBe(
      afterOffseason.awakening!.ovrGain,
    );
    expect(afterOvrAtAwakening).toBe(89);

    // evaluatePostMatchAwakening with seasonNumber=2 blocks already-awakened players (lifetime 1x cap)
    const blocked = evaluatePostMatchAwakening({
      starters: [afterOffseason],
      bench: [],
      matchPlayedNumber: 12,
      round: 12,
      competition: 'league',
      seasonNumber: 2,
      ratingsByPlayerId: { [afterOffseason.id]: 9.5 },
      goalsByPlayerId: { [afterOffseason.id]: 2 },
      assistsByPlayerId: { [afterOffseason.id]: 1 },
      minutesByPlayerId: { [afterOffseason.id]: 90 },
      cleanSheet: true,
      allPlayerStats: {},
      slotSynergies: {
        0: {
          slotIndex: 0,
          playerId: afterOffseason.id,
          neighborBonus: 4,
          managerBonus: 1,
          totalBonus: 5,
          lineCount: 4,
          reasons: [],
          baseEffectiveOvr: 90,
          effectiveOvrWithSynergy: 95,
        },
      },
      managerTraitId: null,
    });
    expect(blocked.triggered).toBe(false);
    expect(blocked.record).toBeNull();
  });

  it('2) player age audit — known adult stars have realistic ages and genuine U20 wonderkids preserved', () => {
    const findByName = (ko: string) =>
      ACTIVE_PLAYERS.find((p) => p.name === ko);

    expect(findByName('메이슨 마운트')?.age).toBe(27);
    expect(findByName('니코라스 카팔도')?.age).toBe(28);
    expect(findByName('이재성')?.age).toBe(34);
    expect(findByName('이강인')?.age).toBe(25);
    expect(findByName('제레미 도쿠')?.age).toBe(24);
    expect(findByName('라민 야말')?.age).toBe(19);
    expect(findByName('워렌 자이르에메리')?.age).toBe(20);

    // Total U20 players across activePlayers (~216 across 2006–2009 real DOB cohorts in 96 clubs, ~2.25/club) vs bloated unverified buckets
    const u20Active = ACTIVE_PLAYERS.filter((p) => (p.age ?? 25) <= 20);
    expect(u20Active.length).toBeGreaterThanOrEqual(20);
    expect(u20Active.length).toBeLessThan(260);

    // uclTeams players also have realistic ages
    const uclPlayers = (uclTeamsRaw as Array<{ roster: Player[] }>).flatMap(
      (t) => t.roster,
    );
    const u20Ucl = uclPlayers.filter((p) => (p.age ?? 25) <= 20);
    expect(u20Ucl.length).toBeLessThan(15);
  });

  it('3) computeTradeSwapPreview supports offseason empty-slot cash insertion preview', () => {
    const baseStarters: (Player | null)[] = Array.from({ length: 11 }, (_, idx) =>
      makePlayer({
        id: `s-${idx}`,
        name: `선발${idx}`,
        position: idx === 0 ? 'GK' : idx <= 4 ? 'DF' : idx <= 7 ? 'MF' : 'FW',
        mainPositions:
          idx === 0 ? ['GK'] : idx <= 4 ? ['CB'] : idx <= 7 ? ['CM'] : ['ST'],
        ovr: 82,
      }),
    );
    const benchWithEmpty: (Player | null)[] = [
      makePlayer({ id: 'b-0', name: '벤치0', position: 'MF', mainPositions: ['CM'], ovr: 79 }),
      null,
      null,
      null,
      null,
    ];
    const chemBefore = calculateChemistry('4-3-3', baseStarters, 'balanced', null);
    const ratingsBefore = calculateTeamRatings(
      '4-3-3',
      baseStarters,
      chemBefore.total,
      null,
      chemBefore.slotSynergies,
      'balanced',
    );
    const incoming = makePlayer({
      id: 'in-1',
      name: '신입 에이스',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 88,
    });

    const preview = computeTradeSwapPreview({
      formationId: '4-3-3',
      starters: baseStarters,
      bench: benchWithEmpty,
      outSlots: [{ area: 'bench', index: 1 }],
      inItems: [{ player: incoming, isFiller: false }],
      tactic: 'balanced',
      managerTraitId: null,
      beforeChemistry: chemBefore,
      beforeRatings: ratingsBefore,
      cashBeforeM: 120,
      cashOfferM: 65,
      allowEmptySlotInsert: true,
    });

    expect(preview.isActive).toBe(true);
    expect(preview.previewBench[1]?.id).toBe('in-1');
    expect(preview.cashAfterM).toBe(55);
  });

  it('4) generateSeasonEndNewsFeed creates rich season-final media & community threads', () => {
    const ace = makePlayer({ id: 'ace-1', name: '손흥민', position: 'FW', ovr: 90, age: 34 });
    const awakened = applyAwakeningToPlayer(
      makePlayer({ id: 'wk-1', name: '유망주 A', position: 'MF', ovr: 80, age: 20 }),
      {
        originalOvr: 80,
        ovrGain: 7,
        round: 30,
        competition: 'league',
        awakenedSeasonNumber: 1,
        statDeltas: [{ key: 'passing', label: '패스', before: 79, after: 87 }],
      },
    );

    const feed = generateSeasonEndNewsFeed({
      stage: 'season_final',
      seasonNumber: 1,
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      userClubName: 'FC 트레블',
      managerName: '김감독',
      finalLeagueRank: 1,
      leagueSize: 20,
      leaguePoints: 94,
      runnerUpGap: 6,
      leagueLosses: 0,
      teamAvgOvr: 86.2,
      cupName: 'FA컵',
      cupWon: true,
      uclParticipated: true,
      uclWon: true,
      isTreble: true,
      isDouble: false,
      starters: [ace, awakened],
      bench: [],
      combinedStats: {},
      thisSeasonAwakenedIds: ['wk-1'],
      ballonDorWinner: {
        playerName: '손흥민',
        isUser: true,
        goals: 34,
        assists: 14,
        avgRating: 8.12,
      },
      worldBestXiUserCount: 4,
    });

    expect(feed.items.length).toBeGreaterThanOrEqual(3);
    expect((feed.communityPosts ?? []).length).toBeGreaterThanOrEqual(2);
    expect(feed.items.some((i) => i.round === 99)).toBe(true);
    // Ensure no user-facing 'AI 각성' or 'AI 구단' jargon leaks
    const joinedText = [
      ...feed.items.map((i) => `${i.headline} ${i.body}`),
      ...(feed.communityPosts ?? []).map((p) => `${p.title} ${p.body}`),
    ].join(' ');
    expect(joinedText).not.toMatch(/AI 각성|AI 리빌딩|AI 구단/);
  });

  it('5) Dynasty season snapshot preserves frozen OVR/age & computes accurate S1 -> S2 Squad Diff + 3-year Story', () => {
    const s1Player = makePlayer({ id: 'p-grow', name: '성장 유망주', ovr: 80, age: 20 });
    const s1Veteran = makePlayer({ id: 'p-vet', name: '은퇴 베테랑', ovr: 86, age: 36 });
    const s1Aging = makePlayer({ id: 'p-age', name: '노화 베테랑', ovr: 88, age: 33 });

    const snapP1 = serializePlayerForSnapshot(s1Player);
    const rebuilt = rebuildPlayerFromSnapshot(
      { ...snapP1, ovr: 87, age: 21 },
      'epl',
      'FC 왕조',
    );
    expect(rebuilt.ovr).toBe(87);
    expect(rebuilt.age).toBe(21);

    const baseScore = {
      leagueConvertedScore: 800,
      leagueRankBonus: 1500,
      cupBonus: 500,
      uclBonus: 2000,
      honorsBonus: 1000,
      underdogBonus: 0,
      squadCraftBonus: 300,
      awardsBonus: 400,
      totalScore: 6500,
      grade: 'S' as const,
    };

    const s1: DynastySeasonSnapshot = {
      seasonNumber: 1,
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leaguePoints: 89,
      leagueTotalRounds: 38,
      leagueRecord: '28승 5무 5패',
      cupName: 'FA컵',
      cupResultLabel: '우승',
      cupWon: true,
      uclResultLabel: '우승',
      uclWon: true,
      isLeagueChampion: true,
      isTreble: true,
      trophies: ['프리미어리그', 'FA컵', 'UCL'],
      teamAvgOvr: 84.5,
      chemistry: 95,
      seasonScore: baseScore,
      awakenedCountThisSeason: 1,
      topScorerSummary: '에이스 28G',
      completedAt: '2026-11-29T00:00:00Z',
      startersSnapshot: [
        serializePlayerForSnapshot(s1Player),
        serializePlayerForSnapshot(s1Veteran),
        serializePlayerForSnapshot(s1Aging),
      ],
      benchSnapshot: [],
      retiredAfterSeasonIds: ['p-vet'],
    };

    const s2Youth = makePlayer({
      id: 'youth-1',
      name: '성골 원석',
      ovr: 76,
      age: 18,
      isYouthAcademy: true,
    });
    const s2Signing = makePlayer({ id: 'sig-1', name: '여름 빅딜', ovr: 87, age: 25 });
    const s2GrownAwakened = applyAwakeningToPlayer(
      { ...s1Player, age: 21 },
      {
        originalOvr: 80,
        ovrGain: 6,
        round: 18,
        competition: 'league',
        awakenedSeasonNumber: 2,
        statDeltas: [],
      },
    );
    const s2: DynastySeasonSnapshot = {
      ...s1,
      seasonNumber: 2,
      startersSnapshot: [
        serializePlayerForSnapshot(s2GrownAwakened),
        { ...serializePlayerForSnapshot(s1Aging), ovr: 85, age: 34 },
        serializePlayerForSnapshot(s2Signing),
      ],
      benchSnapshot: [serializePlayerForSnapshot(s2Youth)],
    };

    const diff = computeDynastySeasonSquadDiff(s1, s2);
    expect(diff).not.toBeNull();
    expect(diff!.retired.map((e) => e.playerId)).toContain('p-vet');
    expect(diff!.youthPromoted.map((e) => e.playerId)).toContain('youth-1');
    expect(diff!.joined.map((e) => e.playerId)).toContain('sig-1');
    expect(diff!.improved.find((e) => e.playerId === 'p-grow')?.ovrDelta).toBe(6);
    expect(diff!.declined.find((e) => e.playerId === 'p-age')?.ovrDelta).toBe(-3);

    const s3: DynastySeasonSnapshot = { ...s2, seasonNumber: 3 };
    const story = generateDynastyChronicleStory({
      clubName: 'FC 왕조',
      managerName: '명장',
      leagueKoreanName: '프리미어리그',
      snapshots: [s1, s2, s3],
      totalTrophies: 9,
      leagueTitles: 3,
      cupTitles: 3,
      uclTitles: 3,
      trebleCount: 3,
      hasLeagueThreepeat: true,
      hasUclThreepeat: true,
      awakenedCount: 3,
      youthAwakenedCount: 1,
    });

    expect(story.intro.length).toBeGreaterThan(20);
    expect(story.chapters.length).toBeGreaterThanOrEqual(3);
  });

  it('6) resolveSeasonBridgeNarrative selects accurate pixel scene moods across outcomes', () => {
    const treble = resolveSeasonBridgeNarrative({
      seasonNumber: 1,
      clubName: 'FC 왕조',
      managerName: '명장',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leagueLosses: 2,
      cupWon: true,
      uclWon: true,
      isTreble: true,
      priorLeagueTitles: 0,
      priorUclTitles: 0,
    });
    expect(treble.mood).toBe('treble_ucl');

    const threepeatHook = resolveSeasonBridgeNarrative({
      seasonNumber: 2,
      clubName: 'FC 왕조',
      managerName: '명장',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 1,
      leagueLosses: 3,
      cupWon: false,
      uclWon: false,
      isTreble: false,
      priorLeagueTitles: 1,
      priorUclTitles: 0,
    });
    expect(threepeatHook.mood).toBe('threepeat_tunnel');

    const nearMiss = resolveSeasonBridgeNarrative({
      seasonNumber: 1,
      clubName: 'FC 도전',
      managerName: '명장',
      leagueKoreanName: '프리미어리그',
      finalLeagueRank: 2,
      leagueLosses: 4,
      cupWon: false,
      uclWon: false,
      uclRunnerUp: true,
      isTreble: false,
      priorLeagueTitles: 0,
      priorUclTitles: 0,
    });
    expect(nearMiss.mood).toBe('near_miss');
  });
});
