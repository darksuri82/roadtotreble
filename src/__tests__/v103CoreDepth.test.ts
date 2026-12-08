import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import fastSimSrc from '../components/league/FastSimModal.tsx?raw';
import seasonDashSrc from '../components/league/SeasonDashboard.tsx?raw';
import { computeSquadPlayerAnalytics } from '../engine/analyticsEngine';
import { computeGlobalSeasonAwards } from '../engine/awardsEngine';
import {
  evaluatePostMatchAwakening,
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../engine/awakeningEngine';
import {
  ADAPTATION_OVR_PENALTY,
  calculateChemistry,
  calculateTeamRatings,
  REGULAR_TRANSFER_ADAPTATION_MATCHES,
  UCL_TRANSFER_ADAPTATION_MATCHES,
} from '../engine/chemistryEngine';
import {
  evaluateLiveTouchlineImpact,
  resimulateRemainingExtraTime,
  resimulateRemainingFirstHalf,
  resimulateRemainingSecondHalf,
  simulateExtraTimeFirstHalf,
  simulateFirstHalf,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import {
  createPitchSimState,
  FIXED_DT,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import { buildTeamTacticalDoctrine } from '../engine/pitchTacticalParams';
import {
  appendTouchlineSegment,
  computePlayerStaminaPct,
} from '../engine/staminaEngine';
import {
  applyRoundResults,
  extractClubStintAsSeasonStats,
  getPlayerAllStintsTotal,
  hasPlayerEarnedCompetitionTrophy,
  normalizeLegacyPlayerStatsMap,
  projectStatsMapForClub,
} from '../engine/standingsEngine';
import {
  analyzeClubPositionNeeds,
  buildTransferClubSquad,
  computePlayerMarketValueM,
  evaluateCoreAceNfsStatus,
  evaluateTradePackage,
  getClubCoreAceIds,
} from '../engine/transferEngine';
import type {
  Club,
  Fixture,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player, Position, SubPosition } from '../types/player';

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  const pos: Position = overrides.position ?? 'FW';
  const ovr = overrides.ovr ?? 82;
  const mainPositions: SubPosition[] =
    overrides.mainPositions ??
    (pos === 'GK'
      ? ['GK']
      : pos === 'DF'
        ? ['CB']
        : pos === 'MF'
          ? ['CM']
          : ['ST']);
  return {
    name: overrides.name ?? `Player ${overrides.id}`,
    position: pos,
    mainPositions,
    secondaryPositions: overrides.secondaryPositions ?? [],
    ovr,
    att: overrides.att ?? (pos === 'FW' ? ovr + 2 : pos === 'MF' ? ovr - 2 : ovr - 12),
    mid: overrides.mid ?? (pos === 'MF' ? ovr + 1 : ovr - 4),
    def: overrides.def ?? (pos === 'DF' || pos === 'GK' ? ovr + 2 : ovr - 14),
    stamina: overrides.stamina ?? 84,
    club: overrides.club ?? 'Test FC',
    nationality: overrides.nationality ?? 'Spain',
    nationalityCode: overrides.nationalityCode ?? 'ES',
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? ['playmaker_10'],
    isLegend: overrides.isLegend ?? false,
    scoutNote: overrides.scoutNote ?? '',
    ...overrides,
  };
}

function makeClub(overrides: Partial<Club> & { id: string }): Club {
  return {
    name: overrides.name ?? `Club ${overrides.id}`,
    shortName: overrides.shortName ?? 'TST',
    att: overrides.att ?? 84,
    mid: overrides.mid ?? 84,
    def: overrides.def ?? 84,
    formation: overrides.formation ?? '4-3-3',
    defaultTactic: overrides.defaultTactic ?? 'possession',
    primaryColor: overrides.primaryColor ?? '#10b981',
    secondaryColor: overrides.secondaryColor ?? '#0f172a',
    topScorers: overrides.topScorers ?? ['Striker A', 'Winger B', 'Mid C'],
    ...overrides,
  };
}

function makeSquad11(prefix: string, clubName: string, baseOvr = 82): Player[] {
  const specs: Array<{ pos: Position; sub: SubPosition; ovrOffset?: number }> = [
    { pos: 'GK', sub: 'GK' },
    { pos: 'DF', sub: 'LB' },
    { pos: 'DF', sub: 'CB' },
    { pos: 'DF', sub: 'CB' },
    { pos: 'DF', sub: 'RB' },
    { pos: 'MF', sub: 'CDM' },
    { pos: 'MF', sub: 'CM' },
    { pos: 'MF', sub: 'CM' },
    { pos: 'FW', sub: 'LW' },
    { pos: 'FW', sub: 'ST', ovrOffset: 4 },
    { pos: 'FW', sub: 'RW' },
  ];
  return specs.map((s, idx) =>
    makePlayer({
      id: `${prefix}-${idx}`,
      name: `${prefix.toUpperCase()} ${idx}`,
      position: s.pos,
      mainPositions: [s.sub],
      ovr: baseOvr + (s.ovrOffset ?? 0),
      club: clubName,
      nationality: 'England',
      nationalityCode: 'GB-ENG',
    }),
  );
}

function makeEmptyStanding(club: Club, isUser = false): StandingRow {
  return {
    teamId: club.id,
    teamName: club.name,
    shortName: club.shortName,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    isUser,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    form: [],
  };
}

describe('v10.3.0 Pillar 1: Per-Club Stints & Strict Trophy Attribution', () => {
  it('separates previous club and user club stints and projects user-club-only team leaders', () => {
    const arsenal = makeClub({
      id: 'ai-arsenal',
      name: 'Arsenal',
      shortName: 'ARS',
      primaryColor: '#ef4444',
      secondaryColor: '#ffffff',
    });
    const myClub = makeClub({
      id: USER_CLUB_ID,
      name: 'My FC',
      shortName: 'MYC',
    });
    const oppClub = makeClub({
      id: 'ai-opp',
      name: 'Opp FC',
      shortName: 'OPP',
    });
    const clubsById: Record<string, Club> = {
      [arsenal.id]: arsenal,
      [myClub.id]: myClub,
      [oppClub.id]: oppClub,
    };

    const starId = 'p-transfer-star';
    let standings: StandingRow[] = [
      makeEmptyStanding(myClub, true),
      makeEmptyStanding(arsenal, false),
      makeEmptyStanding(oppClub, false),
    ];
    let statsMap: Record<string, PlayerSeasonStats> = {};

    // 1) Played 10 league matches & scored 12 goals for previous AI club (Arsenal)
    for (let i = 0; i < 10; i += 1) {
      const goals = i < 2 ? 2 : 1;
      const assists = i === 0 ? 2 : 0;
      const match: MatchResult = {
        fixtureId: `fx-ars-${i}`,
        round: i + 1,
        homeTeamId: arsenal.id,
        awayTeamId: oppClub.id,
        homeGoals: goals,
        awayGoals: 0,
        homeXg: 1.8,
        awayXg: 0.4,
        homePossession: 56,
        homeShots: 14,
        awayShots: 6,
        homeShotsOnTarget: 7,
        awayShotsOnTarget: 2,
        homeTactic: 'possession',
        awayTactic: 'counter',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        homeTacticBonus: 0,
        awayTacticBonus: 0,
        events: [],
        momPlayerId: i < 3 ? starId : 'other-mom',
        momPlayerName: i < 3 ? 'Mid Transfer Star' : 'Other MOM',
        momRating: 8.1,
        playerRatings: [
          {
            playerId: starId,
            playerName: 'Mid Transfer Star',
            teamId: arsenal.id,
            position: 'FW',
            subPosition: 'ST',
            rating: 8.1,
            goals,
            assists,
            xg: 0.9,
            isSub: false,
            minutesPlayed: 90,
          },
        ],
      };
      const updated = applyRoundResults(
        standings,
        [match],
        clubsById,
        statsMap,
        USER_CLUB_ID,
        'league',
      );
      standings = updated.standings;
      statsMap = updated.allPlayerStats;
    }

    // 2) Transfers to user club and plays 3 league matches with 2 goals & 3 assists
    for (let i = 0; i < 3; i += 1) {
      const goals = i < 2 ? 1 : 0;
      const match: MatchResult = {
        fixtureId: `fx-usr-${i}`,
        round: 11 + i,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: oppClub.id,
        homeGoals: Math.max(1, goals),
        awayGoals: 0,
        homeXg: 1.5,
        awayXg: 0.5,
        homePossession: 58,
        homeShots: 13,
        awayShots: 7,
        homeShotsOnTarget: 6,
        awayShotsOnTarget: 2,
        homeTactic: 'possession',
        awayTactic: 'counter',
        homeFormation: '4-3-3',
        awayFormation: '4-3-3',
        homeTacticBonus: 0,
        awayTacticBonus: 0,
        events: [],
        momPlayerId: i === 0 ? starId : 'other-mom',
        momPlayerName: i === 0 ? 'Mid Transfer Star' : 'Other MOM',
        momRating: 7.8,
        playerRatings: [
          {
            playerId: starId,
            playerName: 'Mid Transfer Star',
            teamId: USER_CLUB_ID,
            position: 'FW',
            subPosition: 'ST',
            rating: 7.8,
            goals,
            assists: 1,
            xg: 0.7,
            isSub: false,
            minutesPlayed: 90,
          },
        ],
      };
      const updated = applyRoundResults(
        standings,
        [match],
        clubsById,
        statsMap,
        USER_CLUB_ID,
        'league',
      );
      standings = updated.standings;
      statsMap = updated.allPlayerStats;
    }

    const raw = statsMap[starId];
    expect(raw.appearances).toBe(13);
    expect(raw.goals).toBe(14);
    expect(Object.keys(raw.clubStints ?? {})).toEqual(['ai-arsenal', USER_CLUB_ID]);

    const userStint = extractClubStintAsSeasonStats(raw, USER_CLUB_ID);
    expect(userStint?.appearances).toBe(3);
    expect(userStint?.goals).toBe(2);
    expect(userStint?.assists).toBe(3);

    const prevStint = extractClubStintAsSeasonStats(raw, 'ai-arsenal');
    expect(prevStint?.appearances).toBe(10);
    expect(prevStint?.goals).toBe(12);

    const total = getPlayerAllStintsTotal(raw);
    expect(total.appearances).toBe(13);
    expect(total.goals).toBe(14);

    // Team analytics must aggregate strictly our club's stint (2 goals) while keeping seasonTotalGoals (14)
    const starPlayer = makePlayer({ id: starId, name: 'Mid Transfer Star', ovr: 88 });
    const rows = computeSquadPlayerAnalytics({
      starters: [starPlayer],
      bench: [],
      allPlayerStats: statsMap,
      clubId: USER_CLUB_ID,
    });
    expect(rows[0].goals).toBe(2);
    expect(rows[0].appearances).toBe(3);
    expect(rows[0].seasonTotalGoals).toBe(14);
    expect(rows[0].seasonTotalAppearances).toBe(13);

    // Projecting stats map for user club yields only user stint stats
    const projected = projectStatsMapForClub(statsMap, USER_CLUB_ID);
    expect(projected[starId].goals).toBe(2);
  });

  it('strictly attributes trophies per competition (UCL special-window signing earns UCL only, NOT league/cup)', () => {
    const uclSigningId = 'p-ucl-special';
    const uclOnlyEntry: PlayerSeasonStats = {
      playerId: uclSigningId,
      playerName: 'UCL Mercenary',
      teamId: USER_CLUB_ID,
      teamName: 'My FC',
      teamShortName: 'MYC',
      teamPrimaryColor: '#10b981',
      teamSecondaryColor: '#0f172a',
      isUserTeam: true,
      isLegend: false,
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 90,
      appearances: 28,
      starts: 28,
      subAppearances: 0,
      minutesPlayed: 2500,
      goals: 22,
      assists: 8,
      xgSum: 19,
      cleanSheets: 0,
      momCount: 7,
      ratingSum: 28 * 8.0,
      avgRating: 8.0,
      positionCounts: { ST: 28 },
      clubStints: {
        'ai-rival': {
          teamId: 'ai-rival',
          teamName: 'Rival FC',
          teamShortName: 'RIV',
          teamPrimaryColor: '#3b82f6',
          teamSecondaryColor: '#ffffff',
          isUserTeam: false,
          appearances: 24,
          starts: 24,
          subAppearances: 0,
          minutesPlayed: 2140,
          goals: 19,
          assists: 6,
          xgSum: 16,
          cleanSheets: 0,
          momCount: 5,
          ratingSum: 24 * 7.9,
          avgRating: 7.9,
          positionCounts: { ST: 24 },
          byCompetition: {
            league: {
              appearances: 24,
              starts: 24,
              subAppearances: 0,
              minutesPlayed: 2140,
              goals: 19,
              assists: 6,
              xgSum: 16,
              cleanSheets: 0,
              momCount: 5,
              ratingSum: 24 * 7.9,
              avgRating: 7.9,
            },
          },
        },
        [USER_CLUB_ID]: {
          teamId: USER_CLUB_ID,
          teamName: 'My FC',
          teamShortName: 'MYC',
          teamPrimaryColor: '#10b981',
          teamSecondaryColor: '#0f172a',
          isUserTeam: true,
          appearances: 4,
          starts: 4,
          subAppearances: 0,
          minutesPlayed: 360,
          goals: 3,
          assists: 2,
          xgSum: 3,
          cleanSheets: 0,
          momCount: 2,
          ratingSum: 4 * 8.6,
          avgRating: 8.6,
          positionCounts: { ST: 4 },
          byCompetition: {
            ucl: {
              appearances: 4,
              starts: 4,
              subAppearances: 0,
              minutesPlayed: 360,
              goals: 3,
              assists: 2,
              xgSum: 3,
              cleanSheets: 0,
              momCount: 2,
              ratingSum: 4 * 8.6,
              avgRating: 8.6,
            },
          },
        },
      },
      registeredCompetitionsByClub: {
        'ai-rival': ['league'],
        [USER_CLUB_ID]: ['ucl'],
      },
    };

    expect(
      hasPlayerEarnedCompetitionTrophy({
        stats: uclOnlyEntry,
        clubId: USER_CLUB_ID,
        competition: 'league',
      }),
    ).toBe(false);
    expect(
      hasPlayerEarnedCompetitionTrophy({
        stats: uclOnlyEntry,
        clubId: USER_CLUB_ID,
        competition: 'cup',
      }),
    ).toBe(false);
    expect(
      hasPlayerEarnedCompetitionTrophy({
        stats: uclOnlyEntry,
        clubId: USER_CLUB_ID,
        competition: 'ucl',
      }),
    ).toBe(true);
    expect(
      hasPlayerEarnedCompetitionTrophy({
        stats: uclOnlyEntry,
        clubId: 'ai-rival',
        competition: 'league',
      }),
    ).toBe(true);

    // Ballon d'Or evaluates full-season stats across both clubs, while ONLY attributing earned league trophy to eligible players
    const leagueStandings: StandingRow[] = [
      {
        teamId: USER_CLUB_ID,
        teamName: 'My FC',
        shortName: 'MYC',
        primaryColor: '#10b981',
        secondaryColor: '#0f172a',
        isUser: true,
        played: 38,
        won: 30,
        drawn: 5,
        lost: 3,
        goalsFor: 85,
        goalsAgainst: 25,
        goalDifference: 60,
        points: 95,
        form: ['W', 'W', 'W', 'W', 'W'],
      },
    ];
    const awards = computeGlobalSeasonAwards({
      allLeaguePlayerStats: { [uclSigningId]: uclOnlyEntry },
      cupPlayerStats: {},
      uclPlayerStats: {},
      leagueStandings,
      cup: null,
      ucl: null,
      otherLeagues: {},
      userLeagueId: 'epl',
      userClubId: USER_CLUB_ID,
    });
    const bdEntry = awards.ballonDorTop5.find((c) => c.stats.playerId === uclSigningId);
    expect(bdEntry).toBeDefined();
    expect(bdEntry!.stats.goals).toBe(22); // full-season combined goals across clubs
    expect(bdEntry!.trophies.some((t) => t.includes('리그 우승'))).toBe(false);
  });

  it('migrates legacy saves without clubStints safely via normalizeLegacyPlayerStatsMap', () => {
    const legacyMap: Record<string, PlayerSeasonStats> = {
      'user::legacy-1': {
        playerId: 'legacy-1',
        playerName: 'Legacy Player',
        teamId: USER_CLUB_ID,
        teamName: 'My FC',
        teamShortName: 'MYC',
        teamPrimaryColor: '#10b981',
        teamSecondaryColor: '#0f172a',
        isUserTeam: true,
        isLegend: false,
        position: 'MF',
        mainPositions: ['CM'],
        ovr: 83,
        appearances: 12,
        starts: 12,
        subAppearances: 0,
        minutesPlayed: 1080,
        goals: 4,
        assists: 5,
        xgSum: 3.1,
        cleanSheets: 4,
        momCount: 2,
        ratingSum: 12 * 7.5,
        avgRating: 7.5,
        positionCounts: { CM: 12 },
      },
    };
    const migrated = normalizeLegacyPlayerStatsMap(legacyMap);
    expect(migrated['legacy-1']).toBeDefined();
    expect(migrated['user::legacy-1']).toBeUndefined();
    expect(migrated['legacy-1'].clubStints?.[USER_CLUB_ID]).toBeDefined();
    expect(
      hasPlayerEarnedCompetitionTrophy({
        stats: migrated['legacy-1'],
        clubId: USER_CLUB_ID,
        competition: 'league',
      }),
    ).toBe(true);
  });
});

describe('v10.3.0 Pillar 2: Focused Development (max 2) & Premonition -> Awakening Trigger', () => {
  it('enforces OVR <= 89 active-only eligibility for focused development (85~89 hard mode allowed, 90+ excluded)', () => {
    expect(MAX_FOCUSED_DEVELOPMENT_PLAYERS).toBe(2);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'p84', ovr: 84, isLegend: false })),
    ).toBe(true);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'p85', ovr: 85, isLegend: false })),
    ).toBe(true);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'p89', ovr: 89, isLegend: false })),
    ).toBe(true);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'p90', ovr: 90, isLegend: false })),
    ).toBe(false);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'leg80', ovr: 80, isLegend: true })),
    ).toBe(false);
    expect(
      isEligibleForFocusedDevelopment(makePlayer({ id: 'p82', ovr: 82 }), {
        p82: {
          originalOvr: 82,
          ovrGain: 4,
          round: 10,
          competition: 'league',
          statDeltas: [],
        },
      }),
    ).toBe(false);
  });

  it('accumulates cultivation progress -> fires 1-time premonition -> explodes on decisive match while suppressing unfocused randoms', () => {
    const prospect = makePlayer({
      id: 'p-prospect',
      name: 'Young Gem',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 81,
      playstyles: ['poacher'],
    });
    const unfocused = makePlayer({
      id: 'p-unfocused',
      name: 'Bench Guy',
      position: 'MF',
      mainPositions: ['CM'],
      ovr: 80,
    });
    const classicLegend = makePlayer({
      id: 'cls-legend',
      name: 'Classic Icon',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 82,
      isLegend: true,
    });
    const base11 = makeSquad11('base', 'My FC', 86);
    // Place prospect at 4-3-3 ST slot (index 9), unfocused at CM slot (index 6), classicLegend at LW slot (index 8)
    const starters = [...base11];
    starters[9] = prospect;
    starters[6] = unfocused;
    starters[8] = classicLegend;

    const stats: Record<string, PlayerSeasonStats> = {
      'p-prospect': {
        playerId: 'p-prospect',
        playerName: 'Young Gem',
        teamId: USER_CLUB_ID,
        teamName: 'My FC',
        teamShortName: 'MYC',
        teamPrimaryColor: '#10b981',
        teamSecondaryColor: '#0f172a',
        isUserTeam: true,
        isLegend: false,
        position: 'FW',
        mainPositions: ['ST'],
        ovr: 81,
        appearances: 10,
        starts: 10,
        subAppearances: 0,
        minutesPlayed: 900,
        goals: 8,
        assists: 3,
        xgSum: 6.4,
        cleanSheets: 0,
        momCount: 2,
        ratingSum: 10 * 7.7,
        avgRating: 7.7,
        positionCounts: { ST: 10 },
      },
      'p-unfocused': {
        playerId: 'p-unfocused',
        playerName: 'Bench Guy',
        teamId: USER_CLUB_ID,
        teamName: 'My FC',
        teamShortName: 'MYC',
        teamPrimaryColor: '#10b981',
        teamSecondaryColor: '#0f172a',
        isUserTeam: true,
        isLegend: false,
        position: 'MF',
        mainPositions: ['CM'],
        ovr: 80,
        appearances: 8,
        starts: 8,
        subAppearances: 0,
        minutesPlayed: 700,
        goals: 1,
        assists: 1,
        xgSum: 1.0,
        cleanSheets: 1,
        momCount: 0,
        ratingSum: 8 * 7.1,
        avgRating: 7.1,
        positionCounts: { CM: 8 },
      },
    };

    const prospectSynergy = {
      slotIndex: 9,
      playerId: 'p-prospect',
      neighborBonus: 2,
      managerBonus: 1,
      totalBonus: 3,
      baseEffectiveOvr: 81,
      effectiveOvrWithSynergy: 84,
      reasons: [] as string[],
    };

    // Step 1: Progress crosses 100 -> triggers 1-time premonition alert (requires tactical support + >=8 matches)
    const step1 = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 12,
      round: 12,
      competition: 'league',
      ratingsByPlayerId: { 'p-prospect': 7.9, 'p-unfocused': 7.4, 'cls-legend': 9.2 },
      goalsByPlayerId: { 'p-prospect': 1, 'cls-legend': 3 },
      assistsByPlayerId: { 'p-prospect': 0 },
      minutesByPlayerId: { 'p-prospect': 90, 'p-unfocused': 90, 'cls-legend': 90 },
      cleanSheet: false,
      allPlayerStats: stats,
      slotSynergies: { 9: prospectSynergy },
      managerTraitId: null,
      existingAwakenedPlayers: {},
      focusedPlayerIds: ['p-prospect'],
      existingPremonitions: {},
      awakeningProgressByPlayerId: { 'p-prospect': PREMONITION_PROGRESS_THRESHOLD - 4 },
      rng: () => 0.99,
    });

    expect(step1.premonitionTriggered).toBe(true);
    expect(step1.newPremonition?.playerId).toBe('p-prospect');
    expect(step1.premonitionAlert?.playerName).toBe('Young Gem');
    expect(step1.premonitionAlert?.hintText.length).toBeGreaterThan(5);
    expect(step1.triggered).toBe(false);

    // Natural-position-only player (0 synergy, no manager fit, mediocre season avg 6.9) creeps slowly & holds at 95%
    const noSupportStats: Record<string, PlayerSeasonStats> = {
      ...stats,
      'p-unfocused': { ...stats['p-unfocused'], avgRating: 6.9, ratingSum: 8 * 6.9 },
    };
    const noSupportCheck = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 12,
      round: 12,
      competition: 'league',
      ratingsByPlayerId: { 'p-unfocused': 6.9 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      minutesByPlayerId: { 'p-unfocused': 90 },
      cleanSheet: false,
      allPlayerStats: noSupportStats,
      slotSynergies: {},
      managerTraitId: null,
      existingAwakenedPlayers: {},
      focusedPlayerIds: ['p-unfocused'],
      existingPremonitions: {},
      awakeningProgressByPlayerId: { 'p-unfocused': 94 },
      rng: () => 0.99,
    });
    expect(noSupportCheck.premonitionTriggered).toBe(false);
    expect(noSupportCheck.nextProgressByPlayerId?.['p-unfocused']).toBeLessThanOrEqual(95);

    // Step 2: In premonition + decisive big-match MOM performance -> reliable awakening explosion for supported prospect
    const step2 = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 13,
      round: 13,
      competition: 'league',
      ratingsByPlayerId: { 'p-prospect': 8.6, 'p-unfocused': 7.4, 'cls-legend': 9.5 },
      goalsByPlayerId: { 'p-prospect': 2 },
      assistsByPlayerId: { 'p-prospect': 1 },
      minutesByPlayerId: { 'p-prospect': 90, 'p-unfocused': 90, 'cls-legend': 90 },
      cleanSheet: false,
      momPlayerId: 'p-prospect',
      isStrongOpponent: true,
      hadPreviousMatchGaByPlayerId: { 'p-prospect': true },
      allPlayerStats: stats,
      slotSynergies: { 9: prospectSynergy },
      managerTraitId: null,
      existingAwakenedPlayers: {},
      focusedPlayerIds: ['p-prospect'],
      existingPremonitions: { 'p-prospect': step1.newPremonition! },
      awakeningProgressByPlayerId: step1.nextProgressByPlayerId,
      rng: () => 0.3, // below balanced decisive premonition trigger (~0.36 without manager fit, ~0.46+ with fit)
    });

    expect(step2.triggered).toBe(true);
    expect(step2.awakenedPlayer?.id).toBe('p-prospect');
    expect(step2.awakenedPlayer!.ovr).toBeGreaterThan(81);
    expect(step2.record!.ovrGain).toBeGreaterThanOrEqual(2);

    // Unfocused non-MVP player & Classics should not hijack awakening on moderate rolls
    const step3 = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 14,
      round: 14,
      competition: 'league',
      ratingsByPlayerId: { 'p-unfocused': 7.5, 'cls-legend': 9.6 },
      goalsByPlayerId: { 'cls-legend': 3 },
      assistsByPlayerId: {},
      minutesByPlayerId: { 'p-unfocused': 90, 'cls-legend': 90 },
      cleanSheet: false,
      allPlayerStats: stats,
      slotSynergies: {},
      managerTraitId: null,
      existingAwakenedPlayers: {},
      focusedPlayerIds: ['other-focused-id'],
      existingPremonitions: {},
      rng: () => 0.1,
    });
    expect(step3.triggered).toBe(false);
  });
});

describe('v10.3.0 Pillar 3: Core Ace NFS Lock & New-Signing Adaptation Period', () => {
  it('locks AI club top 1-2 OVR 87+ aces as NFS and unlocks only under the 3 exceptions', () => {
    const aiClub = makeClub({ id: 'ai-city', name: 'Man City', shortName: 'MCI' });
    const ace1 = makePlayer({ id: 'ace-91', name: 'Ace 91', ovr: 91, position: 'FW' });
    const ace2 = makePlayer({ id: 'ace-88', name: 'Ace 88', ovr: 88, position: 'MF' });
    const starter85 = makePlayer({ id: 'st-85', name: 'Starter 85', ovr: 85, position: 'DF' });
    const aiRoster = [ace1, ace2, starter85, ...makeSquad11('mci', 'Man City', 81).slice(3)];

    const coreIds = getClubCoreAceIds(aiRoster);
    expect(coreIds.has('ace-91')).toBe(true);
    expect(coreIds.has('ace-88')).toBe(true);
    expect(coreIds.has('st-85')).toBe(false);

    // Default mid-table user vs strong AI club (#3) -> LOCKED
    const locked = evaluateCoreAceNfsStatus({
      player: ace1,
      coreAceIds: coreIds,
      clubRank: 3,
      leagueSize: 20,
      userRank: 6,
      isShockBargain: false,
      championBonusActive: false,
    });
    expect(locked.isCoreAce).toBe(true);
    expect(locked.isLockedNfs).toBe(true);

    // Exception 1: AI club slumped into lower half (#14 of 20) -> UNLOCKED
    const unlockedBySlump = evaluateCoreAceNfsStatus({
      player: ace1,
      coreAceIds: coreIds,
      clubRank: 14,
      leagueSize: 20,
      userRank: 6,
      isShockBargain: false,
      championBonusActive: false,
    });
    expect(unlockedBySlump.isLockedNfs).toBe(false);

    // Exception 2: Shock bargain active -> UNLOCKED
    const unlockedByBargain = evaluateCoreAceNfsStatus({
      player: ace1,
      coreAceIds: coreIds,
      clubRank: 2,
      leagueSize: 20,
      userRank: 10,
      isShockBargain: true,
      championBonusActive: false,
    });
    expect(unlockedByBargain.isLockedNfs).toBe(false);

    // Exception 3: User club is top-table contender (rank #1 or championBonusActive) -> UNLOCKED (with prestige flag)
    const unlockedByPrestige = evaluateCoreAceNfsStatus({
      player: ace1,
      coreAceIds: coreIds,
      clubRank: 2,
      leagueSize: 20,
      userRank: 1,
      isShockBargain: false,
      championBonusActive: false,
    });
    expect(unlockedByPrestige.isLockedNfs).toBe(false);
    expect(unlockedByPrestige.unlockedByPrestige).toBe(true);

    // evaluateTradePackage blocks locked core ace
    const userSquad = makeSquad11('usr', 'My FC', 85);
    const blockedEval = evaluateTradePackage({
      userSentPlayers: [userSquad[9]],
      aiTargetPlayers: [ace1],
      aiClub,
      aiRoster,
      aiNeeds: analyzeClubPositionNeeds(aiRoster),
      userSquad,
      allPlayerStats: {},
      userRank: 6,
      userLeagueSize: 20,
      aiClubRank: 3,
      aiLeagueSize: 20,
    });
    expect(blockedEval.blockedReason).toBeTruthy();

    // Even when prestige-unlocked (userRank 1), bench-filler low-OVR package is still blocked
    const benchFiller1 = makePlayer({ id: 'bf-1', ovr: 79, position: 'FW' });
    const benchFiller2 = makePlayer({ id: 'bf-2', ovr: 78, position: 'MF' });
    const cheeseEval = evaluateTradePackage({
      userSentPlayers: [benchFiller1, benchFiller2],
      aiTargetPlayers: [ace1],
      aiFillerPlayers: [aiRoster[5]],
      aiClub,
      aiRoster,
      aiNeeds: analyzeClubPositionNeeds(aiRoster),
      userSquad: [...userSquad, benchFiller1, benchFiller2],
      allPlayerStats: {},
      userRank: 1,
      userLeagueSize: 20,
      aiClubRank: 2,
      aiLeagueSize: 20,
    });
    expect(cheeseEval.blockedReason).toBeTruthy();

    // buildTransferClubSquad annotates isCoreAceNfs cleanly
    const builtTargets = buildTransferClubSquad({
      club: aiClub,
      leagueId: 'epl',
      ownedIds: new Set(),
      aiRoster,
      clubRank: 3,
      leagueSize: 20,
      currentRound: 10,
      totalRounds: 38,
      windowIndex: 0,
      userRank: 7,
      userLeagueSize: 20,
      allPlayerStats: {},
      isUserLeague: true,
      strictRosterOnly: true,
    });
    const aceTarget = builtTargets.find((t) => t.player.id === 'ace-91');
    expect(aceTarget?.isCoreAceNfs).toBe(true);

    // Pricing policy preserved: market value depends on OVR/form/needs, zero age discount
    const mv88a = computePlayerMarketValueM(ace2);
    const mv88b = computePlayerMarketValueM({ ...ace2, id: 'ace-88-copy' });
    expect(mv88a).toBe(mv88b);
  });

  it('applies adaptation period (halved neighbor synergy + -1 OVR) to new signings while leaving draft originals untouched', () => {
    expect(REGULAR_TRANSFER_ADAPTATION_MATCHES).toBe(3);
    expect(UCL_TRANSFER_ADAPTATION_MATCHES).toBe(2);
    expect(ADAPTATION_OVR_PENALTY).toBe(-1);

    const starters = makeSquad11('adapt', 'Real Madrid', 84);
    // All 11 share same club & nationality -> strong neighbor synergy on striker (slot 9)
    const baselineChem = calculateChemistry('4-3-3', starters, 'possession', null);
    const baselineRatings = calculateTeamRatings(
      '4-3-3',
      starters,
      baselineChem.total,
      null,
      baselineChem.slotSynergies,
      'possession',
    );

    const strikerId = starters[9].id;
    const adaptedChem = calculateChemistry(
      '4-3-3',
      starters,
      'possession',
      null,
      undefined,
      { adaptationMatches: { [strikerId]: 3 } },
    );
    const adaptedRatings = calculateTeamRatings(
      '4-3-3',
      starters,
      adaptedChem.total,
      null,
      adaptedChem.slotSynergies,
      'possession',
    );

    const baseSlot = baselineChem.slotSynergies[9];
    const adaptSlot = adaptedChem.slotSynergies[9];
    expect(baseSlot.neighborBonus).toBeGreaterThanOrEqual(2);
    expect(adaptSlot.neighborBonus).toBe(Math.floor(baseSlot.neighborBonus / 2));
    expect(adaptSlot.adaptationRemaining).toBe(3);
    expect(adaptSlot.adaptationPenalty).toBe(-1);
    expect(adaptedRatings.effectiveAtt).toBeLessThan(baselineRatings.effectiveAtt);
    // Unaffected draft original (slot 10) keeps full neighbor synergy & zero penalty
    expect(adaptedChem.slotSynergies[10].adaptationPenalty ?? 0).toBe(0);
    expect(adaptedChem.slotSynergies[10].neighborBonus).toBe(
      baselineChem.slotSynergies[10].neighborBonus,
    );
  });
});

describe('v10.3.0 Pillar 4: 2D Live Touchline Directives (Man-Marking & 3-Step Tempo Switch)', () => {
  it('applies realistic tempo & man-marking effects and tradeoffs in matchEngine and staminaEngine', () => {
    const myStarters = makeSquad11('my', 'My FC', 84);
    const oppStarters = makeSquad11('opp', 'Opp FC', 84);
    const oppAce = oppStarters[9]; // ST OVR 88
    const myDefender = myStarters[2]; // CB OVR 84

    const parkLate = evaluateLiveTouchlineImpact({
      directives: { tempo: 'park', manMark: null },
      userRoster: myStarters,
      oppRoster: oppStarters,
      evalMinute: 75,
    });
    const parkEarly = evaluateLiveTouchlineImpact({
      directives: { tempo: 'park', manMark: null },
      userRoster: myStarters,
      oppRoster: oppStarters,
      evalMinute: 30,
    });
    const allOut = evaluateLiveTouchlineImpact({
      directives: { tempo: 'all_out', manMark: null },
      userRoster: myStarters,
      oppRoster: oppStarters,
      evalMinute: 75,
    });
    const manMark = evaluateLiveTouchlineImpact({
      directives: {
        tempo: 'balanced',
        manMark: {
          markerPlayerId: myDefender.id,
          markerPlayerName: myDefender.name,
          targetPlayerId: oppAce.id,
          targetPlayerName: oppAce.name,
        },
      },
      userRoster: myStarters,
      oppRoster: oppStarters,
      evalMinute: 65,
    });

    // Park lowers both own xG and opponent xG; parking too early reduces defensive payoff vs late game
    expect(parkLate.xgBonus).toBeLessThan(0);
    expect(parkLate.oppXgPenalty).toBeGreaterThan(0);
    expect(parkLate.possessionBonus).toBeLessThan(0);
    expect(parkEarly.oppXgPenalty).toBeLessThan(parkLate.oppXgPenalty);

    // All-out surges own attack & xG while opening defensive counter risk
    expect(allOut.attDelta).toBeGreaterThan(0);
    expect(allOut.xgBonus).toBeGreaterThan(0);
    expect(allOut.defDelta).toBeLessThan(0);
    expect(allOut.oppXgPenalty).toBeLessThan(0);

    // Man-marking clearly suppresses target ace threat with defensive-cover tradeoff
    expect(manMark.markedTargetId).toBe(oppAce.id);
    expect(manMark.markedTargetMult).toBeLessThan(0.65);
    expect(manMark.oppXgPenalty).toBeGreaterThan(0);
    expect(manMark.defDelta).toBeLessThan(0);

    // Stamina drain tradeoffs: all_out & man-marking drain faster; park conserves energy
    const balStam = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CB',
      tactic: 'possession',
      minutesPlayed: 70,
      tempoMode: 'balanced',
    });
    const allOutStam = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CB',
      tactic: 'possession',
      minutesPlayed: 70,
      tempoMode: 'all_out',
    });
    const parkStam = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CB',
      tactic: 'possession',
      minutesPlayed: 70,
      tempoMode: 'park',
    });
    const markStam = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CB',
      tactic: 'possession',
      minutesPlayed: 70,
      tempoMode: 'balanced',
      isManMarking: true,
    });
    expect(allOutStam).toBeLessThan(balStam);
    expect(parkStam).toBeGreaterThan(balStam);
    expect(markStam).toBeLessThan(balStam);
  });

  it('wires 2D tactical doctrine + marker tracking and live resimulation across 1H, 2H, and ET', () => {
    const homeClub = makeClub({ id: USER_CLUB_ID, name: 'My FC', shortName: 'MYC' });
    const awayClub = makeClub({ id: 'ai-opp', name: 'Opp FC', shortName: 'OPP' });
    const homeStarters = makeSquad11('home', 'My FC', 85);
    const awayStarters = makeSquad11('away', 'Opp FC', 85);
    const marker = homeStarters[2];
    const target = awayStarters[9];

    const directives = {
      tempo: 'all_out' as const,
      manMark: {
        markerPlayerId: marker.id,
        markerPlayerName: marker.name,
        targetPlayerId: target.id,
        targetPlayerName: target.name,
      },
    };

    const doctrine = buildTeamTacticalDoctrine({
      my: {
        formation: '4-3-3',
        tactic: 'possession',
        starters: homeStarters,
        managerTraitId: null,
        managerOvr: 84,
        touchlineDirectives: directives,
      },
      opp: {
        formation: '4-3-3',
        tactic: 'counter',
        starters: awayStarters,
        managerTraitId: null,
        managerOvr: 82,
      },
      minute: 70,
      scoreDiff: -1,
      isBigMatch: true,
    });
    expect(doctrine.tempoMode).toBe('all_out');
    expect(doctrine.manMark?.markerPlayerId).toBe(marker.id);

    const sim = createPitchSimState({
      seed: 'v103-mark-test',
      homeTeamId: USER_CLUB_ID,
      awayTeamId: awayClub.id,
      home: {
        formation: '4-3-3',
        tactic: 'possession',
        starters: homeStarters,
        managerTraitId: null,
        managerOvr: 84,
        touchlineDirectives: directives,
      },
      away: {
        formation: '4-3-3',
        tactic: 'counter',
        starters: awayStarters,
        managerTraitId: null,
        managerOvr: 82,
      },
      startMinute: 0,
      endMinute: 45,
      half: 1,
      targetHomePossession: 45,
      homeShotsTarget: 6,
      awayShotsTarget: 6,
      homeXgTarget: 0.9,
      awayXgTarget: 0.9,
      homeGoalsSoFar: 0,
      awayGoalsSoFar: 0,
      events: [],
    });
    // Force away possession so home marker activates 1v1 goal-side tracking
    sim.possessionIsHome = false;
    sim.ball.ownerTeamIsHome = false;
    sim.ball.ownerIdx = 6;
    // v12.32: no magnet pull - the forced carrier must actually have the ball at his feet
    sim.ball.x = sim.awayAgents[6].x;
    sim.ball.y = sim.awayAgents[6].y;
    sim.ball.prevX = sim.ball.x;
    sim.ball.prevY = sim.ball.y;
    for (let step = 0; step < 8; step += 1) {
      stepPitchSim(sim, FIXED_DT);
    }
    const markerAgent = sim.homeAgents.find((a) => a.profile.playerId === marker.id);
    expect(markerAgent?.roleAction).toBe('mark');

    // Live resimulation across 1H, 2H, and ET preserves prior timeline and completes cleanly
    const fixture: Fixture = {
      id: 'fx-v103-live',
      round: 5,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: awayClub.id,
      played: false,
    };
    const chem = calculateChemistry('4-3-3', homeStarters, 'possession', null);
    const ratings = calculateTeamRatings(
      '4-3-3',
      homeStarters,
      chem.total,
      null,
      chem.slotSynergies,
      'possession',
    );
    const baseCtx = {
      userClubId: USER_CLUB_ID,
      starters: homeStarters,
      bench: [],
      formation: '4-3-3' as const,
      tactic: 'possession' as const,
      chemistry: chem.total,
      ratings,
      slotSynergies: chem.slotSynergies,
      managerTraitId: null,
      touchlineDirectives: directives,
    };

    const ht = simulateFirstHalf({
      fixture,
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    const htResim = resimulateRemainingFirstHalf({
      halftime: ht,
      fromMinute: 25,
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    expect(htResim.firstHalfEvents.some((e) => e.type === 'halftime')).toBe(true);

    const fullRes = simulateSecondHalf({
      halftime: htResim,
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    const shResim = resimulateRemainingSecondHalf({
      halftime: htResim,
      currentResult: fullRes,
      fromMinute: 65,
      newSubs: [],
      allSubsSoFar: [],
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    expect(shResim.events.some((e) => e.type === 'fulltime')).toBe(true);

    const et1 = simulateExtraTimeFirstHalf({
      baseResult: { ...shResim, homeGoals: 1, awayGoals: 1 },
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    const et1Resim = resimulateRemainingExtraTime({
      halftime: htResim,
      currentResult: et1,
      fromMinute: 98,
      endMinute: 105,
      homeClub,
      awayClub,
      homeRoster: homeStarters,
      awayRoster: awayStarters,
      userContext: baseCtx,
    });
    expect(et1Resim.extraTime).toBeDefined();
  });
});

describe('v10.3.0 Hotfix Regression: Round 19 (Window 2) StaffCoach <-> TransferMarket Non-Deadlock', () => {
  it('guarantees StaffCoachHireModal is NOT blocked by isTransferOpen when Window 2 opens at 19R/17R', () => {
    const startIdx = appSrc.indexOf('const hasPendingStaffCoach = Boolean(');
    expect(startIdx).toBeGreaterThan(-1);
    const endIdx = appSrc.indexOf(');', startIdx);
    const staffCoachDef = appSrc.slice(startIdx, endIdx);

    // Must NOT include !isTransferOpen, otherwise Window 2 (19R) deadlocks with SeasonDashboard's !hasPendingStaffCoach && <TransferMarketModal />
    expect(staffCoachDef).not.toContain('!isTransferOpen');
    expect(staffCoachDef).toContain('!pendingAwakeningAlert');
    expect(staffCoachDef).toContain('!pendingPremonitionAlert');

    // Dashboards & FastSim must also pause cleanly on pendingPremonitionAlerts
    expect(seasonDashSrc).toContain('hasPendingPremonition');
    expect(fastSimSrc).toContain('hasPendingPremonition');
  });

  it('integrates in-match stamina monotonically across tempo/man-mark toggles (never heals or jumps retroactively)', () => {
    // 0'~60' in all_out
    const tlAllOut = appendTouchlineSegment(undefined, 0, {
      tempo: 'all_out',
      manMark: null,
    });
    const stamAt60BeforeSwitch = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CM',
      tactic: 'possession',
      minutesPlayed: 60,
      entryMinute: 0,
      currentMinute: 60,
      playerId: 'p-cm',
      touchlineTimeline: tlAllOut,
    });

    // At minute 60, manager switches all_out -> park: stamina at minute 60 MUST NOT jump upward!
    const tlSwitchedToPark = appendTouchlineSegment(tlAllOut, 60, {
      tempo: 'park',
      manMark: null,
    });
    const stamAt60AfterSwitch = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CM',
      tactic: 'possession',
      minutesPlayed: 60,
      entryMinute: 0,
      currentMinute: 60,
      playerId: 'p-cm',
      touchlineTimeline: tlSwitchedToPark,
    });
    expect(stamAt60AfterSwitch).toBe(stamAt60BeforeSwitch);

    // From 60' -> 85', switching to park drains slower than staying in all_out, yet NEVER increases stamina
    const stamAt85Park = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CM',
      tactic: 'possession',
      minutesPlayed: 85,
      entryMinute: 0,
      currentMinute: 85,
      playerId: 'p-cm',
      touchlineTimeline: tlSwitchedToPark,
    });
    const stamAt85StillAllOut = computePlayerStaminaPct({
      staminaStat: 82,
      subPosition: 'CM',
      tactic: 'possession',
      minutesPlayed: 85,
      entryMinute: 0,
      currentMinute: 85,
      playerId: 'p-cm',
      touchlineTimeline: tlAllOut,
    });
    expect(stamAt85Park).toBeLessThan(stamAt60AfterSwitch);
    expect(stamAt85Park).toBeGreaterThan(stamAt85StillAllOut);
  });
});

