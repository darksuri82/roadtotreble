import { describe, expect, it } from 'vitest';
import {
  handleOffseasonDecideBigClubBid,
  handleOffseasonDecideExpiringContract,
} from '../store/dynastyReducerHelpers';
import type { GameState } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';

function makePlayer(overrides: Partial<Player> = {}): Player {
  const ovr = overrides.ovr ?? 88;
  return {
    id: overrides.id ?? 'p-1',
    name: overrides.name ?? '케난 일디즈',
    position: overrides.position ?? 'FW',
    mainPositions: overrides.mainPositions ?? ['LW'],
    secondaryPositions: overrides.secondaryPositions ?? ['ST'],
    ovr,
    att: overrides.att ?? ovr,
    mid: overrides.mid ?? ovr - 4,
    def: overrides.def ?? 50,
    stamina: overrides.stamina ?? 86,
    nationality: overrides.nationality ?? '튀르키예',
    nationalityCode: overrides.nationalityCode ?? 'TR',
    club: overrides.club ?? '유저 FC',
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? [],
    scoutNote: overrides.scoutNote ?? '',
    isLegend: overrides.isLegend ?? false,
    age: overrides.age ?? 22,
    ...overrides,
  };
}

function makeBuyingClub(id: string, name: string): Club {
  return {
    id,
    name,
    shortName: name.slice(0, 3).toUpperCase(),
    att: 84,
    mid: 83,
    def: 82,
    formation: '4-3-3',
    defaultTactic: 'balanced',
    primaryColor: '#cc0000',
    secondaryColor: '#ffffff',
    topScorers: ['선수 A', '선수 B', '선수 C'],
  };
}

function makeOffseasonGameState(): {
  state: GameState;
  overlapPlayer: Player;
  otherBidPlayer: Player;
  otherRenewPlayer: Player;
} {
  const overlapPlayer = makePlayer({ id: 'p-yildiz', name: '케난 일디즈', ovr: 90 });
  const otherBidPlayer = makePlayer({ id: 'p-estevao', name: '이스테방', ovr: 91 });
  const otherRenewPlayer = makePlayer({
    id: 'p-calafiori',
    name: '리카르도 칼라피오리',
    position: 'DF',
    mainPositions: ['CB'],
    ovr: 87,
    age: 25,
  });
  const gk = makePlayer({
    id: 'p-gk',
    name: '주전 GK',
    position: 'GK',
    mainPositions: ['GK'],
    ovr: 85,
  });

  const stuttgart = makeBuyingClub('stuttgart', 'VfB 슈투트가르트');
  const dortmund = makeBuyingClub('dortmund', '보루시아 도르트문트');

  const state = {
    phase: 'offseason',
    userClub: {
      id: 'user-club',
      name: '유저 FC',
      shortName: 'UFC',
      leagueId: 'epl',
      att: 88,
      mid: 87,
      def: 86,
      formation: '4-3-3',
      primaryColor: '#111111',
      secondaryColor: '#ffffff',
      isUser: true,
    },
    starters: [gk, overlapPlayer, otherBidPlayer, otherRenewPlayer, ...Array(7).fill(null)],
    bench: Array(5).fill(null),
    season: {
      leagueId: 'epl',
      clubs: [],
      aiRosters: {},
      standings: [],
      otherLeagues: {
        bundesliga: {
          leagueId: 'bundesliga',
          clubs: [stuttgart, dortmund],
          aiRosters: {
            [stuttgart.id]: [makePlayer({ id: 'ai-1', name: 'AI 1', club: stuttgart.name, leagueId: 'bundesliga' })],
            [dortmund.id]: [makePlayer({ id: 'ai-2', name: 'AI 2', club: dortmund.name, leagueId: 'bundesliga' })],
          },
          standings: [],
          schedule: [],
          currentRound: 1,
          totalRounds: 34,
        },
      },
      budgetState: {
        transferCashM: 200,
        ffpPenaltyActive: false,
        chemPenalty: 0,
      },
    },
    dynasty: {
      dynastyRunId: 'dyn-test',
      currentSeasonNumber: 1,
      isDynastyContinuation: true,
      season1FullFiveLeaguePool: true,
      seasonSnapshots: [],
      cumulativeUserClubStats: {},
      lifetimeAwakenedPlayerIds: [],
      youthGraduateIds: [],
      retiredPlayerIds: [],
      uclExternalRosters: {},
      dynastyArchived: false,
      offseason: {
        targetSeasonNumber: 2,
        step: 2,
        prevTeamAvgOvr: 86,
        prevChemistry: 90,
        classicContracts: [
          {
            player: overlapPlayer,
            renewalCostM: 83,
            decision: 'pending',
          },
        ],
        expiringContracts: [
          {
            player: overlapPlayer,
            reasonType: 'awakened_ace',
            reasonBadge: '각성 에이스 · 충성도 -30%',
            loyaltyDiscountPct: 30,
            surchargePct: 0,
            baseMarketValueM: 164,
            renewalCostM: 83,
            decision: 'pending',
          },
          {
            player: otherRenewPlayer,
            reasonType: 'midseason_signing',
            reasonBadge: '이적생 계약 만료',
            loyaltyDiscountPct: 0,
            surchargePct: 0,
            baseMarketValueM: 113,
            renewalCostM: 66,
            decision: 'pending',
          },
        ],
        bigClubBids: [
          {
            id: 'bid-estevao',
            player: otherBidPlayer,
            buyingClub: dortmund,
            buyingLeagueId: 'bundesliga',
            offerCashM: 238,
            marketValueM: 181,
            pitch: '도르트문트 오퍼',
            status: 'pending',
          },
          {
            id: 'bid-yildiz',
            player: overlapPlayer,
            buyingClub: stuttgart,
            buyingLeagueId: 'bundesliga',
            offerCashM: 194,
            marketValueM: 164,
            pitch: '슈투트가르트 오퍼',
            status: 'pending',
          },
        ],
      },
    },
  } as unknown as GameState;

  return { state, overlapPlayer, otherBidPlayer, otherRenewPlayer };
}

describe('Offseason overlapping contract renewal & big-club sale offer synchronization', () => {
  it('removes overlapping big-club sale offer when the player is renewed', () => {
    const { state, overlapPlayer, otherBidPlayer } = makeOffseasonGameState();

    const next = handleOffseasonDecideExpiringContract(state, overlapPlayer.id, 'renewed');
    const off = next.dynasty!.offseason!;

    const renewed = off.expiringContracts!.find((c) => c.player.id === overlapPlayer.id);
    expect(renewed?.decision).toBe('renewed');
    expect(off.bigClubBids.map((b) => b.player.id)).toEqual([otherBidPlayer.id]);
    expect(next.season!.budgetState!.transferCashM).toBe(200 - 83);
  });

  it('removes overlapping contract renewal entry when the player is sold via big-club bid', () => {
    const { state, overlapPlayer, otherRenewPlayer } = makeOffseasonGameState();

    const next = handleOffseasonDecideBigClubBid(state, 'bid-yildiz', 'accepted');
    const off = next.dynasty!.offseason!;

    expect(off.expiringContracts!.map((c) => c.player.id)).toEqual([otherRenewPlayer.id]);
    expect(off.classicContracts.map((c) => c.player.id)).toEqual([]);
    const acceptedBid = off.bigClubBids.find((b) => b.id === 'bid-yildiz');
    expect(acceptedBid?.status).toBe('accepted');
    // €194M gross - 15% commission (€29M) = €165M net proceeds
    expect(next.season!.budgetState!.transferCashM).toBe(200 + 165);
    expect(next.starters.some((p) => p?.id === overlapPlayer.id)).toBe(false);
  });

  it('keeps overlapping contract renewal entry when the big-club bid is rejected', () => {
    const { state, overlapPlayer } = makeOffseasonGameState();

    const next = handleOffseasonDecideBigClubBid(state, 'bid-yildiz', 'rejected');
    const off = next.dynasty!.offseason!;

    const item = off.expiringContracts!.find((c) => c.player.id === overlapPlayer.id);
    expect(item?.decision).toBe('pending');
    expect(off.bigClubBids.find((b) => b.id === 'bid-yildiz')?.status).toBe('rejected');
  });

  it('removes overlapping big-club sale offer when the player is released as FA', () => {
    const { state, overlapPlayer, otherBidPlayer } = makeOffseasonGameState();

    const next = handleOffseasonDecideExpiringContract(state, overlapPlayer.id, 'released', () => 0.5);
    const off = next.dynasty!.offseason!;

    expect(off.bigClubBids.map((b) => b.player.id)).toEqual([otherBidPlayer.id]);
    expect(next.starters.some((p) => p?.id === overlapPlayer.id)).toBe(false);
  });
});
