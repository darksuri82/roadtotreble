import { describe, expect, it } from 'vitest';
import { appendFormerClubOnTransfer } from '../data/formerClubs';
import { evaluatePairLink } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { applyAwakeningToPlayer } from '../engine/awakeningEngine';
import { applyOffseasonDeltaToPlayer, getPlayerAge } from '../engine/dynastyAgingEngine';
import { computeOffseasonFinanceSummary } from '../engine/offseasonEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';

function withLocalStorage<T>(serialized: string, fn: () => T): T {
  const prev = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>([['football_draft_game_state_v5', serialized]]);
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  try {
    return fn();
  } finally {
    if (prev === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prev;
    }
  }
}

function makeBaseSeasonState(): {
  state: GameState;
  calafiori: Player;
  yildiz: Player;
  kayode: Player;
} {
  const calafiori = ACTIVE_PLAYERS.find((p) => p.id === 'act-210')!;
  const yildiz = ACTIVE_PLAYERS.find((p) => p.id === 'act-125')!;
  const kayode = ACTIVE_PLAYERS.find((p) => p.id === 'act-559')!;
  const gks = ACTIVE_PLAYERS.filter((p) => p.position === 'GK').slice(0, 2);
  const used = new Set([calafiori.id, yildiz.id, kayode.id, ...gks.map((p) => p.id)]);
  const others = ACTIVE_PLAYERS.filter((p) => !used.has(p.id) && p.position !== 'GK').slice(0, 11);

  const starters: (Player | null)[] = [
    gks[0],
    calafiori,
    kayode,
    yildiz,
    ...others.slice(0, 7),
  ];
  const bench: (Player | null)[] = [gks[1], ...others.slice(7, 11)];

  let st: GameState = {
    ...createInitialState(),
    phase: 'league_select',
    formation: '4-3-3',
    starters,
    bench,
  };
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return { state: st, calafiori, yildiz, kayode };
}

describe('Dynasty offseason squad growth preservation across reload', () => {
  it('preserves offseason OVR/age growth for normal and previously awakened players on reload', () => {
    const { state, calafiori, yildiz, kayode } = makeBaseSeasonState();

    // Simulate Season 1 awakening on Yildiz (+2 OVR: 86 -> 88)
    const awakenedYildiz = applyAwakeningToPlayer(yildiz, {
      originalOvr: yildiz.ovr,
      ovrGain: 2,
      round: 20,
      competition: 'league',
      statDeltas: [{ key: 'sho', label: '슈팅', before: 84, after: 87 }],
      awakenedSeasonNumber: 1,
    });

    // Simulate offseason evolution: Calafiori 84->87, Kayode 84->85, Yildiz 88->90
    const evolvedCalafiori = applyOffseasonDeltaToPlayer({
      player: calafiori,
      newAge: getPlayerAge(calafiori) + 1,
      ovrDelta: 3,
      staminaDelta: 1,
      phyDelta: 2,
    });
    const evolvedKayode = applyOffseasonDeltaToPlayer({
      player: kayode,
      newAge: getPlayerAge(kayode) + 1,
      ovrDelta: 1,
      staminaDelta: 1,
      phyDelta: 1,
    });
    const evolvedYildiz = applyOffseasonDeltaToPlayer({
      player: awakenedYildiz,
      newAge: getPlayerAge(awakenedYildiz) + 1,
      ovrDelta: 2,
      staminaDelta: 1,
      phyDelta: 2,
    });

    const nextStarters = [...state.starters];
    nextStarters[1] = evolvedCalafiori;
    nextStarters[2] = evolvedKayode;
    nextStarters[3] = evolvedYildiz;

    const offseasonState: GameState = {
      ...state,
      phase: 'offseason',
      starters: nextStarters,
      season: {
        ...state.season!,
        seasonNumber: 1,
        awakenedPlayers: { [yildiz.id]: awakenedYildiz.awakening! },
        playerConditions: {
          [calafiori.id]: {
            morale: -3,
            injury: null,
            consecutiveBenchMatches: 0,
            consecutiveMatchesPlayed: 5,
            recentGoalDrought: 0,
          },
        },
      },
      dynasty: {
        ...state.dynasty!,
        isDynastyContinuation: true,
        currentSeasonNumber: 1,
        lifetimeAwakenedPlayerIds: [yildiz.id],
      },
    };

    const raw = JSON.stringify(compactGameStateForStorage(offseasonState));
    const reloaded = withLocalStorage(raw, () => loadSavedGameState());

    const byId = new Map(
      [...reloaded.starters, ...reloaded.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => [p.id, p]),
    );

    expect(byId.get(calafiori.id)?.ovr).toBe(87);
    expect(byId.get(calafiori.id)?.age).toBe(getPlayerAge(calafiori) + 1);
    expect(byId.get(kayode.id)?.ovr).toBe(85);
    expect(byId.get(yildiz.id)?.ovr).toBe(90);
    expect(byId.get(yildiz.id)?.awakening?.ovrGain).toBe(2);
    expect(reloaded.season?.playerConditions).toEqual({});
  });

  it('self-heals an already-reverted mid-offseason save using agingReport and expiringContracts snapshots', () => {
    const { state, calafiori, kayode } = makeBaseSeasonState();

    const evolvedCalafiori = applyOffseasonDeltaToPlayer({
      player: calafiori,
      newAge: getPlayerAge(calafiori) + 1,
      ovrDelta: 3,
      staminaDelta: 1,
      phyDelta: 2,
    });

    // Simulate a save that was ALREADY corrupted by the pre-fix reload bug:
    // starters hold Season 1 canonical stats (84, 84), while offseason agingReport & expiringContracts hold 87 & 85.
    const corruptedOffseasonState: GameState = {
      ...state,
      phase: 'offseason',
      dynasty: {
        ...state.dynasty!,
        isDynastyContinuation: true,
        currentSeasonNumber: 1,
        offseason: {
          targetSeasonNumber: 2,
          step: 4,
          prevTeamAvgOvr: 84,
          prevChemistry: 80,
          finance: computeOffseasonFinanceSummary({
            leagueRank: 1,
            leagueSize: 20,
            cup: null,
            ucl: null,
            squad: [],
            carryOverCashM: 50,
          }),
          agingReport: {
            prevStarterAvgOvr: 84,
            postAgingStarterAvgOvr: 85,
            userChanges: [
              {
                playerId: calafiori.id,
                playerName: calafiori.name,
                clubId: 'user-club',
                clubName: '유저 FC',
                position: calafiori.position,
                oldAge: getPlayerAge(calafiori),
                newAge: getPlayerAge(calafiori) + 1,
                oldOvr: calafiori.ovr,
                newOvr: 87,
                ovrDelta: 3,
                oldStamina: calafiori.stamina,
                newStamina: calafiori.stamina + 1,
                retired: false,
                reason: '폭발 성장',
              },
              {
                playerId: kayode.id,
                playerName: kayode.name,
                clubId: 'user-club',
                clubName: '유저 FC',
                position: kayode.position,
                oldAge: getPlayerAge(kayode),
                newAge: getPlayerAge(kayode) + 1,
                oldOvr: kayode.ovr,
                newOvr: 85,
                ovrDelta: 1,
                oldStamina: kayode.stamina,
                newStamina: kayode.stamina + 1,
                retired: false,
                reason: '성장',
              },
            ],
            userRetirements: [],
            worldNotableRetirements: [],
            worldYouthBreakouts: [],
            aiTransfers: [],
          },
          expiringContracts: [
            {
              player: evolvedCalafiori,
              reasonType: 'midseason_signing',
              reasonBadge: '이적생 계약 만료',
              loyaltyDiscountPct: 0,
              surchargePct: 0,
              baseMarketValueM: 113,
              renewalCostM: 66,
              decision: 'renewed',
            },
          ],
          classicContracts: [],
          bigClubBids: [],
          offeredStaffCoachIds: [],
          selectedStaffCoachId: null,
          staffCoachDecisionDone: true,
          youthCandidates: [],
          youthDecisionDone: true,
          signedYouthPlayerId: null,
          summerAttemptsRemaining: 4,
          summerMaxAttempts: 4,
          summerHasSpun: false,
          summerRolledClubs: [],
          scoutedPosition: null,
          bosmanPool: [],
          buyoutTargets: [],
          summerAttemptedPlayerIds: [],
          summerSignedPlayerIds: [],
          summerLastMessage: null,
          pendingHijack: null,
          emergencyFillCount: 0,
        },
      },
    };

    const raw = JSON.stringify(compactGameStateForStorage(corruptedOffseasonState));
    const repaired = withLocalStorage(raw, () => loadSavedGameState());

    const byId = new Map(
      [...repaired.starters, ...repaired.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => [p.id, p]),
    );

    expect(byId.get(calafiori.id)?.ovr).toBe(87);
    expect(byId.get(calafiori.id)?.age).toBe(getPlayerAge(calafiori) + 1);
    expect(byId.get(kayode.id)?.ovr).toBe(85);
    expect(byId.get(kayode.id)?.age).toBe(getPlayerAge(kayode) + 1);
  });

  it('preserves Arsenal club link between Max Dowman and Myles Lewis-Skelly after transfers', () => {
    const skelly = ACTIVE_PLAYERS.find((p) => p.id === 'act-0007')!;
    const dowman = ACTIVE_PLAYERS.find((p) => p.id === 'act-0009')!;

    // User signs Lewis-Skelly (club becomes userClub.name), Dowman moves to another AI club
    const signedSkelly: Player = {
      ...skelly,
      club: '신농유나이티드',
      formerClubs: appendFormerClubOnTransfer(skelly, '신농유나이티드'),
    };
    const transferredDowman: Player = {
      ...dowman,
      club: '보루시아 도르트문트',
      formerClubs: appendFormerClubOnTransfer(dowman, '보루시아 도르트문트'),
    };

    const link = evaluatePairLink(transferredDowman, signedSkelly);
    expect(link.activeLines).toContain('club');
    expect(link.reason).toContain('아스널');
  });

  it('preserves club link via appendFormerClubOnTransfer even for players not listed in VERIFIED_CAREER_CLUBS_BY_NAME', () => {
    const brentfordPlayers = ACTIVE_PLAYERS.filter((p) => p.club === '브렌트포드').slice(0, 2);
    expect(brentfordPlayers).toHaveLength(2);
    const [p1, p2] = brentfordPlayers;

    const signedP1: Player = {
      ...p1,
      club: '신농유나이티드',
      formerClubs: appendFormerClubOnTransfer(p1, '신농유나이티드'),
    };

    const link = evaluatePairLink(signedP1, p2);
    expect(link.activeLines).toContain('club');
    expect(link.reason).toContain('브렌트포드');
  });
});
