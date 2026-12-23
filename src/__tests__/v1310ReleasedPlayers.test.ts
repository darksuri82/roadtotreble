import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertGlobalRosterIntegrity } from '../engine/rosterIntegrity';
import { createInitialState, gameReducer, loadSavedGameState } from '../store/GameContext';
import { PHASE2_STORAGE_KEY } from '../types/phase2';
import type { PendingTransferHijack } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';

type GameAction = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const squadOf = (s: GameState) => [...s.starters, ...s.bench].filter((p): p is Player => p !== null);

/** The clubs that hold him, anywhere in the five leagues */
function clubsHolding(s: GameState, id: string): string[] {
  const season = s.season!;
  const rosters = [season.aiRosters, ...Object.values(season.otherLeagues ?? {}).map((l) => l?.aiRosters ?? {})];
  return rosters.flatMap((r) => Object.entries(r).flatMap(([club, list]) => (list.some((p) => p.id === id) ? [club] : [])));
}

function toOffseason(): GameState {
  let s = run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
    { type: 'SKIP_TO_SEASON_END' },
    { type: 'ENTER_UCL_MODE' },
  );
  if (s.season?.ucl && !s.season.ucl.completed) s = run(s, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
  s = run(s, { type: 'ENTER_DYNASTY_OFFSEASON' });
  expect(s.phase).toBe('offseason');
  return s;
}

describe('v13.1.0 새 선수 자리를 내준 우리 선수는 사라지지 않는다', () => {
  let base: GameState;
  let leaver: Player;
  let target: Player;

  beforeAll(() => {
    base = toOffseason();
    // a full squad of 16, so a new signing needs somebody to leave
    for (let i = 0; i < 16 && squadOf(base).length < 16; i += 1) base = run(base, { type: 'OFFSEASON_EMERGENCY_FILL' });
    expect(squadOf(base).length).toBe(16);
    leaver = squadOf(base).find((p) => p.position === 'MF' && !p.isLegend)!;
    const seller = Object.entries(base.season!.aiRosters).find(([id]) => id !== 'user')!;
    target = seller[1].find((p) => p.position === 'MF')!;
    const cash = base.season!.budgetState!;
    base = {
      ...base,
      season: { ...base.season!, budgetState: { ...cash, transferCashM: 900 } },
      dynasty: { ...base.dynasty!, offseason: { ...base.dynasty!.offseason!, summerAttemptsRemaining: 3, pendingHijack: null } },
    };
  });

  const hijackOf = (over: Partial<PendingTransferHijack>): GameState => {
    const club = base.season!.clubs.find((c) => !c.isUser && base.season!.aiRosters[c.id]?.some((p) => p.id === target.id))!;
    const rival = base.season!.clubs.find((c) => !c.isUser && c.id !== club.id)!;
    const hijack: PendingTransferHijack = {
      id: 'hj', targetPlayer: target, sellingClubName: club.name, sellingLeagueId: 'epl', hijackingClub: rival,
      hijackingLeagueId: 'epl', matchCashRequiredM: 5, userSentPlayerIds: [], originalCashOfferM: 10,
      isOffseasonCashOnly: false, headline: '', detail: '', ...over,
    };
    return { ...base, dynasty: { ...base.dynasty!, offseason: { ...base.dynasty!.offseason!, pendingHijack: hijack } } };
  };

  it('보스만 영입으로 자리를 비운 선수는 다른 구단으로 간다', () => {
    const off = base.dynasty!.offseason!;
    const offer = (off.bosmanPool ?? [])[0];
    expect(offer).toBeDefined();
    const withTarget: GameState = {
      ...base,
      dynasty: { ...base.dynasty!, offseason: { ...off, bosmanPool: [{ ...offer, status: 'available', signingBonusM: 1 }] } },
    };
    const next = [0.99, 0.5, 0.01]
      .map((roll) => {
        const real = Math.random;
        Math.random = () => roll;
        try {
          return run(withTarget, { type: 'OFFSEASON_SIGN_BOSMAN', payload: { bosmanTargetId: offer.id, releasePlayerId: leaver.id } } as GameAction);
        } finally {
          Math.random = real;
        }
      })
      .map((s) => (s.dynasty?.offseason?.pendingHijack ? run(s, { type: 'OFFSEASON_RESOLVE_HIJACK', payload: { matchBid: true } }) : s))
      .find((s) => squadOf(s).some((p) => p.id === offer.player.id));
    expect(next).toBeDefined();
    expect(squadOf(next!).some((p) => p.id === leaver.id)).toBe(false);
    expect(clubsHolding(next!, leaver.id)).toHaveLength(1);
    expect(assertGlobalRosterIntegrity(next!).duplicates).toEqual([]);
  });

  it('가로채기에 맞불을 놓고 방출한 선수도, 맞교환으로 내준 선수도 새 팀이 있다', () => {
    const buyout = run(hijackOf({ isBuyoutDeal: true, releaseUserPlayerId: leaver.id }), {
      type: 'OFFSEASON_RESOLVE_HIJACK',
      payload: { matchBid: true },
    });
    expect(squadOf(buyout).some((p) => p.id === target.id)).toBe(true);
    expect(clubsHolding(buyout, leaver.id)).toHaveLength(1);

    const swap = hijackOf({ userSentPlayerIds: [leaver.id] });
    const swapped = run(swap, { type: 'OFFSEASON_RESOLVE_HIJACK', payload: { matchBid: true } });
    const seller = swap.season!.clubs.find((c) => c.name === swap.dynasty!.offseason!.pendingHijack!.sellingClubName)!;
    expect(squadOf(swapped).some((p) => p.id === target.id)).toBe(true);
    expect(clubsHolding(swapped, leaver.id)).toEqual([seller.id]);
    expect(swapped.dynasty!.formerUserPlayers?.[leaver.id]?.departureType).toBe('trade');
    expect(assertGlobalRosterIntegrity(swapped).duplicates).toEqual([]);
  });
});

describe('v13.1.0 아무도 읽지 않던 시즌 마감 사본', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      },
    });
  });

  it('예전 세이브에 남은 사본은 불러올 때 지운다', () => {
    window.localStorage.setItem(PHASE2_STORAGE_KEY, 'x'.repeat(1000));
    loadSavedGameState();
    expect(window.localStorage.getItem(PHASE2_STORAGE_KEY)).toBeNull();
  });
});
