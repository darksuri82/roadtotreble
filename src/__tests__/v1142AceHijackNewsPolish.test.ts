import { describe, expect, it } from 'vitest';
import {
  computeUclNewsStep,
  generateRoundNewsFeed,
} from '../engine/newsEngine';
import { selectSeasonTeamAce } from '../engine/standingsEngine';
import {
  analyzeClubPositionNeeds,
  buildTransferClubSquad,
} from '../engine/transferEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import {
  addPlayerToAiClubRoster,
  deduplicateSeasonWorldRosters,
} from '../store/dynastyReducerHelpers';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';
import type { UclTournamentState } from '../types/ucl';

function makeStat(overrides: Partial<PlayerSeasonStats>): PlayerSeasonStats {
  return {
    playerId: 'p-1',
    playerName: '테스트 선수',
    teamId: 'user-club',
    teamName: '손아지',
    teamShortName: 'SON',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    position: 'FW',
    mainPositions: ['ST'],
    ovr: 84,
    appearances: 35,
    starts: 34,
    subAppearances: 1,
    minutesPlayed: 3000,
    goals: 18,
    assists: 7,
    xgSum: 15,
    cleanSheets: 0,
    momCount: 5,
    ratingSum: 262.5,
    avgRating: 7.5,
    positionCounts: { ST: 35 },
    isLegend: false,
    ...overrides,
  };
}

function setupStartedSeason() {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return s;
}

describe('v11.4.2 Ace criteria, Hijack/World Uniqueness & Timely Cup/UCL News', () => {
  it('1. selectSeasonTeamAce excludes 1-game rating flukes and rewards full-season appearances + cumulative stats', () => {
    const cameoStriker = makeStat({
      playerId: 'balogun',
      playerName: '폴라린 발로건',
      position: 'FW',
      appearances: 1,
      starts: 1,
      goals: 1,
      assists: 0,
      momCount: 1,
      avgRating: 8.3,
    });
    const startingAce = makeStat({
      playerId: 'ace-fw',
      playerName: '주전 에이스',
      position: 'FW',
      appearances: 38,
      starts: 38,
      goals: 22,
      assists: 9,
      momCount: 7,
      avgRating: 7.48,
    });
    const startingKeeper = makeStat({
      playerId: 'ace-gk',
      playerName: '마트베이 사포노프',
      position: 'GK',
      mainPositions: ['GK'],
      appearances: 38,
      starts: 38,
      goals: 0,
      assists: 0,
      cleanSheets: 21,
      momCount: 4,
      avgRating: 7.52,
    });

    const picked = selectSeasonTeamAce([cameoStriker, startingAce, startingKeeper]);
    expect(picked?.playerId).toBe('ace-fw');
    expect(picked?.playerId).not.toBe('balogun');
  });

  it('2. TRANSFER_RESOLVE_HIJACK withdraw removes player from selling club, rolledClubs, incomingOffers, and keeps strictly 1 world copy', () => {
    const s = setupStartedSeason();
    const season = s.season!;
    const aiClubs = season.clubs.filter((c) => !c.isUser);
    const sellingClub = aiClubs[0];
    const hijackingClub = aiClubs[1];
    const targetPlayer = season.aiRosters[sellingClub.id][0];
    const userSent = s.starters[0]!;

    const stateWithPendingHijack = {
      ...s,
      season: {
        ...season,
        transferMarket: {
          ...season.transferMarket,
          isOpen: true,
          rolledClubs: [
            {
              reelIndex: 0,
              club: sellingClub,
              leagueId: season.leagueId,
              isLegendSlot: false,
              clubRank: 5,
              leagueSize: 20,
              squad: buildTransferClubSquad({
                club: sellingClub,
                leagueId: season.leagueId,
                ownedIds: new Set(
                  [...s.starters, ...s.bench]
                    .filter((p): p is Player => p !== null)
                    .map((p) => p.id),
                ),
                aiRoster: season.aiRosters[sellingClub.id],
                clubRank: 5,
                leagueSize: 20,
                currentRound: 10,
                totalRounds: 38,
                windowIndex: 0,
                userRank: 3,
                userLeagueSize: 20,
                allPlayerStats: season.allPlayerStats,
                isUserLeague: true,
              }),
              clubNeeds: analyzeClubPositionNeeds(season.aiRosters[sellingClub.id]),
            },
          ],
          incomingOffers: [
            {
              id: 'inc-1',
              club: sellingClub,
              leagueId: season.leagueId,
              clubRank: 5,
              leagueSize: 20,
              userRequestedPlayers: [userSent],
              aiOffersPlayers: [targetPlayer],
              headline: '역제안',
              gmQuote: '트레이드 어때요?',
              aiPitch: '핵심 자원 맞트레이드를 제안합니다.',
              clubNeeds: analyzeClubPositionNeeds(season.aiRosters[sellingClub.id]),
              status: 'pending' as const,
            },
          ],
          pendingHijack: {
            id: 'hj-1',
            targetPlayer,
            sellingClubName: sellingClub.name,
            sellingLeagueId: season.leagueId,
            hijackingClub,
            hijackingLeagueId: season.leagueId,
            matchCashRequiredM: 15,
            originalCashOfferM: 10,
            userSentPlayerIds: [userSent.id],
            isOffseasonCashOnly: false,
            headline: '하이재킹!',
            detail: '상대가 더 높은 금액을 제시했습니다.',
          },
        },
      },
    };

    const resolved = gameReducer(stateWithPendingHijack, {
      type: 'TRANSFER_RESOLVE_HIJACK',
      payload: { matchBid: false },
    });

    const nextSeason = resolved.season!;
    // Selling club must NO LONGER have targetPlayer
    expect(
      nextSeason.aiRosters[sellingClub.id].some((p) => p.id === targetPlayer.id),
    ).toBe(false);
    // Hijacking club MUST have targetPlayer
    expect(
      nextSeason.aiRosters[hijackingClub.id].some((p) => p.id === targetPlayer.id),
    ).toBe(true);
    // Rolled club card must NOT still display targetPlayer
    expect(
      nextSeason.transferMarket.rolledClubs.some((r) =>
        r.squad.some((t) => t.player.id === targetPlayer.id),
      ),
    ).toBe(false);
    // Pending incoming offer featuring targetPlayer must be invalidated
    expect(nextSeason.transferMarket.incomingOffers?.[0]?.status).toBe('rejected');

    // Count global occurrences across all leagues
    let totalCount = 0;
    for (const roster of Object.values(nextSeason.aiRosters)) {
      totalCount += roster.filter((p) => p.id === targetPlayer.id).length;
    }
    for (const bg of Object.values(nextSeason.otherLeagues ?? {})) {
      for (const roster of Object.values(bg?.aiRosters ?? {})) {
        totalCount += roster.filter((p) => p.id === targetPlayer.id).length;
      }
    }
    expect(totalCount).toBe(1);
  });

  it('3. addPlayerToAiClubRoster & deduplicateSeasonWorldRosters eliminate duplicate players across Big-5 leagues', () => {
    const s = setupStartedSeason();
    const season = s.season!;
    const aiClubs = season.clubs.filter((c) => !c.isUser);
    const clubA = aiClubs[0];
    const clubB = aiClubs[1];
    const star = season.aiRosters[clubA.id][0];

    // Transfer star from clubA -> clubB via addPlayerToAiClubRoster
    const moved = addPlayerToAiClubRoster({
      season,
      targetClub: clubB,
      targetLeagueId: season.leagueId,
      player: star,
    });
    expect(moved.aiRosters[clubA.id].some((p) => p.id === star.id)).toBe(false);
    expect(moved.aiRosters[clubB.id].some((p) => p.id === star.id)).toBe(true);

    // Deliberately corrupt state with a duplicate copy on clubA and verify self-heal
    const corrupted = {
      ...moved,
      aiRosters: {
        ...moved.aiRosters,
        [clubA.id]: [star, ...moved.aiRosters[clubA.id].slice(1)],
      },
      worldTransferLogs: [
        {
          playerId: star.id,
          playerName: star.name,
          ovr: star.ovr,
          age: star.age ?? 25,
          position: star.position,
          fromClubName: clubA.name,
          toClubName: clubB.name,
          leagueId: season.leagueId,
          feeM: 55,
          round: 5,
        },
      ],
    };
    const healed = deduplicateSeasonWorldRosters({
      season: corrupted,
      userOwnedIds: new Set(
        [...s.starters, ...s.bench].filter((p): p is Player => p !== null).map((p) => p.id),
      ),
    });
    expect(healed.aiRosters[clubA.id].some((p) => p.id === star.id)).toBe(false);
    expect(healed.aiRosters[clubB.id].some((p) => p.id === star.id)).toBe(true);
  });

  it('4. newsEngine enforces season timing, verifies current club on transfers, and highlights UCL Finals', () => {
    const s = setupStartedSeason();
    const season = s.season!;
    const aiClubs = season.clubs.filter((c) => !c.isUser);
    const clubA = aiClubs[0];
    const clubB = aiClubs[1];
    const star = season.aiRosters[clubA.id][0];

    // Round 2: stale/outdated transfer claiming star is at clubB (while star is actually still at clubA) must NOT broadcast,
    // and early Round 2 must NOT generate slump/NFS or title-race spam
    const r2Feed = generateRoundNewsFeed({
      seasonNumber: 1,
      round: 2,
      totalRounds: 38,
      competition: 'league',
      leagueId: season.leagueId,
      userClubName: s.userClub.name,
      formation: s.formation,
      activeTactic: season.defaultTactic,
      starters: s.starters,
      bench: s.bench,
      clubs: season.clubs,
      aiRosters: season.aiRosters,
      standings: season.standings,
      transferWindows: season.transferWindows,
      completedWindows: [],
      lastUserMatch: null,
      allPlayerStats: season.allPlayerStats,
      recentAiTransfers: [
        {
          playerId: star.id,
          playerName: star.name,
          ovr: 88,
          age: 24,
          position: star.position,
          fromClubName: clubA.name,
          toClubName: clubB.name, // mismatched! star is actually still at clubA
          leagueId: season.leagueId,
          feeM: 75,
          round: 0,
        },
      ],
      otherLeagues: season.otherLeagues,
    });

    expect(r2Feed.items.some((it) => it.id.includes('world-bigdeal'))).toBe(false);
    expect(r2Feed.items.some((it) => it.id.includes('transfer-nfs'))).toBe(false);
    expect(r2Feed.items.some((it) => it.id.includes('golden-race'))).toBe(false);

    // UCL Final Preview must advance step to 17 and produce top-priority UCL Final headline without "리그"
    const mockUclFinal: UclTournamentState = {
      clubs: season.clubs,
      teams: [],
      aiRosters: season.aiRosters,
      standings: season.standings,
      leaguePhaseFixtures: [],
      leaguePhaseRound: 8,
      stage: 'final',
      userLeaguePhaseRank: 1,
      enteredViaPlayoff: false,
      knockoutLeg: 1,
      ties: {
        playoff: [],
        r16: [],
        qf: [],
        sf: [],
        final: [
          {
            id: 'ucl-final-1',
            stage: 'final',
            tieIndex: 0,
            teamAId: 'user-club',
            teamBId: clubA.id,
            aggTeamA: 0,
            aggTeamB: 0,
            winnerId: null,
          },
        ],
      },
      userEliminatedAt: null,
      championTeamId: null,
      lastUserMatch: null,
      completed: false,
    };

    expect(computeUclNewsStep(mockUclFinal)).toBe(17);

    const uclFinalFeed = generateRoundNewsFeed({
      seasonNumber: 1,
      round: 17,
      totalRounds: 8,
      competition: 'ucl',
      leagueId: season.leagueId,
      userClubName: s.userClub.name,
      formation: s.formation,
      activeTactic: season.defaultTactic,
      starters: s.starters,
      bench: s.bench,
      clubs: mockUclFinal.clubs,
      aiRosters: mockUclFinal.aiRosters,
      standings: mockUclFinal.standings,
      transferWindows: season.transferWindows,
      completedWindows: [1, 2, 3],
      lastUserMatch: null,
      allPlayerStats: season.uclPlayerStats,
      ucl: mockUclFinal,
    });

    const finalPreview = uclFinalFeed.items.find((it) =>
      it.id.includes('ucl-final-preview'),
    );
    expect(finalPreview).toBeDefined();
    expect(finalPreview!.priority).toBeGreaterThanOrEqual(114);
    expect(finalPreview!.headline).toContain('UCL 결승');
    expect(finalPreview!.headline).not.toContain('리그');
  });
});
