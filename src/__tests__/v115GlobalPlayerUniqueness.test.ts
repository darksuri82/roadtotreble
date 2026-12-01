import { describe, expect, it } from 'vitest';
import {
  ACTIVE_PLAYERS,
  buildAiClubSquad16,
  getClubRealDepthPool,
  LEAGUES,
} from '../engine/dataLoader';
import {
  collectGlobalAllocatedIds,
  enforceGlobalPlayerUniqueness,
  findWorldDuplicatePlayerIds,
} from '../engine/globalPlayerUniqueness';
import { runOffseasonWorldEvolution } from '../engine/dynastyAgingEngine';
import { createUclTournamentState, UCL_EXTERNAL_TEAMS } from '../engine/uclEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
  persistGameStateToStorage,
} from '../store/GameContext';
import {
  addPlayerToAiClubRoster,
  removePlayerFromSellingAiClub,
} from '../store/dynastyReducerHelpers';
import { resolveClubRoster } from '../utils/playerLookup';
import type { OffseasonBigClubBid } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player } from '../types/player';

function setupStartedSeason(): GameState {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return s;
}

function userSquad(state: GameState): Player[] {
  return [...state.starters, ...state.bench].filter((p): p is Player => p !== null);
}

function userIds(state: GameState): Set<string> {
  return new Set(userSquad(state).map((p) => p.id));
}

/** Picks a real outfield catalog starter still playing for his original (catalog) club. */
function pickHomeGrownStar(state: GameState): { origin: Club; star: Player } {
  const season = state.season!;
  const owned = userIds(state);
  for (const club of season.clubs) {
    if (club.isUser) continue;
    const roster = season.aiRosters[club.id] ?? [];
    const star = roster.find(
      (p) =>
        !p.isGenerated &&
        !p.isLegend &&
        p.position === 'DF' &&
        p.club === club.name &&
        !owned.has(p.id) &&
        (p.age ?? 25) <= 27 &&
        ACTIVE_PLAYERS.some((ap) => ap.id === p.id && ap.club === club.name),
    );
    if (star) return { origin: club, star };
  }
  throw new Error('no home-grown star found');
}

function otherLeagueClub(state: GameState, leagueId: LeagueId, index = 0): Club {
  const bg = state.season!.otherLeagues[leagueId];
  if (!bg) throw new Error(`missing background league ${leagueId}`);
  return bg.clubs[index];
}

/** Simulates "user buys the star from his original club and grows him to OVR 90". */
function userBuysAndGrows(state: GameState, star: Player): { state: GameState; grown: Player } {
  const season = state.season!;
  const owned = userIds(state);
  const scrubbed = removePlayerFromSellingAiClub({
    season,
    playerId: star.id,
    excludeIds: new Set([...owned, star.id]),
  });
  const grown: Player = {
    ...star,
    ovr: 90,
    att: star.att + 3,
    mid: star.mid + 3,
    def: star.def + 6,
    club: state.userClub.name,
  };
  const slot = state.starters.findIndex((p) => p !== null && p.position === star.position);
  const starters = state.starters.map((p, i) => (i === slot ? grown : p));
  return {
    grown,
    state: enforceGlobalPlayerUniqueness({ ...state, starters, season: scrubbed }),
  };
}

function clubViews(state: GameState, club: Club, leagueId: LeagueId): Player[] {
  const season = state.season!;
  const owned = userIds(state);
  const exclude = new Set<string>([...owned, ...(season.departedPlayerIds ?? [])]);
  const liveRoster =
    season.aiRosters[club.id] ?? season.otherLeagues[leagueId]?.aiRosters?.[club.id];
  return [
    ...resolveClubRoster({
      clubId: club.id,
      club,
      leagueId,
      season,
      userStarters: state.starters,
      userBench: state.bench,
    }),
    ...getClubRealDepthPool(club.name, exclude),
    ...buildAiClubSquad16({
      club,
      leagueId,
      liveAiRoster: liveRoster,
      ownedIds: owned,
      excludeIds: exclude,
    }).all16,
  ];
}

function expectZeroDuplicates(state: GameState): void {
  expect(findWorldDuplicatePlayerIds(state)).toEqual([]);
}

function sellInOffseason(state: GameState, player: Player, buyer: Club, leagueId: LeagueId): GameState {
  const bid: OffseasonBigClubBid = {
    id: 'bid-test-1',
    player,
    buyingClub: buyer,
    buyingLeagueId: leagueId,
    offerCashM: 80,
    marketValueM: 70,
    pitch: '',
    status: 'pending',
  };
  const withBid: GameState = {
    ...state,
    dynasty: {
      ...state.dynasty!,
      offseason: {
        ...state.dynasty!.offseason!,
        bigClubBids: [bid],
        expiringContracts: [],
        classicContracts: [],
      },
    },
  };
  let next = gameReducer(withBid, {
    type: 'OFFSEASON_DECIDE_BIG_CLUB_BID',
    payload: { bidId: bid.id, decision: 'accepted' },
  });
  for (let i = 0; i < 16 && userSquad(next).length < 16; i += 1) {
    next = gameReducer(next, { type: 'OFFSEASON_EMERGENCY_FILL' });
  }
  return next;
}

describe('v11.5.0 world-wide player uniqueness (one player id = one club)', () => {
  it('1. offseason sale to another club: next-season rebuild never re-creates him at the origin club', () => {
    const base = setupStartedSeason();
    const { origin, star } = pickHomeGrownStar(base);
    const bought = userBuysAndGrows(base, star);
    let s = gameReducer(bought.state, { type: 'ENTER_DYNASTY_OFFSEASON' });
    expect(s.phase).toBe('offseason');
    const grown = userSquad(s).find((p) => p.id === star.id);
    expect(grown).toBeDefined();

    const buyer = otherLeagueClub(s, 'bundesliga');
    s = sellInOffseason(s, grown!, buyer, 'bundesliga');
    expect(userIds(s).has(star.id)).toBe(false);

    s = gameReducer(s, { type: 'START_NEXT_DYNASTY_SEASON' });
    expect(s.phase).toBe('season');
    expect(s.season!.seasonNumber).toBe(2);

    const buyerRoster = s.season!.otherLeagues.bundesliga!.aiRosters![buyer.id];
    const moved = buyerRoster.find((p) => p.id === star.id);
    expect(moved).toBeDefined();
    expect(moved!.ovr).toBeGreaterThanOrEqual(88);
    expect(s.season!.aiRosters[origin.id].some((p) => p.id === star.id)).toBe(false);
    // Every catalog-derived view of the origin club (squad view, depth pool, 16-man build) stays clean
    expect(clubViews(s, origin, 'epl').some((p) => p.id === star.id)).toBe(false);
    expect(collectGlobalAllocatedIds(s).has(star.id)).toBe(true);
    expectZeroDuplicates(s);

    // Season 2 -> 3 rebuild still respects the Season-1 sale
    s = gameReducer(s, { type: 'ENTER_DYNASTY_OFFSEASON' });
    for (let i = 0; i < 16 && userSquad(s).length < 16; i += 1) {
      s = gameReducer(s, { type: 'OFFSEASON_EMERGENCY_FILL' });
    }
    s = gameReducer(s, { type: 'START_NEXT_DYNASTY_SEASON' });
    expect(s.season!.seasonNumber).toBe(3);
    expect(clubViews(s, origin, 'epl').some((p) => p.id === star.id)).toBe(false);
    expectZeroDuplicates(s);
  });

  it('2. mid-season sale to another club keeps exactly one copy and blocks catalog re-spawn', () => {
    const base = setupStartedSeason();
    const { origin, star } = pickHomeGrownStar(base);
    const { state: bought, grown } = userBuysAndGrows(base, star);
    const buyer = otherLeagueClub(bought, 'laliga', 1);

    // User sells the grown player mid-season: he leaves the squad and joins the buying club
    const replacementSlot = bought.starters.findIndex((p) => p?.id === star.id);
    const filler: Player = {
      ...grown,
      id: 'gen-test-filler',
      name: '테스트 충원',
      ovr: 70,
      isGenerated: true,
    };
    const soldSeason = addPlayerToAiClubRoster({
      season: bought.season!,
      targetClub: buyer,
      targetLeagueId: 'laliga',
      player: grown,
    });
    const sold = enforceGlobalPlayerUniqueness({
      ...bought,
      starters: bought.starters.map((p, i) => (i === replacementSlot ? filler : p)),
      season: soldSeason,
    });

    expect(sold.season!.departedPlayerIds).toContain(star.id);
    expect(clubViews(sold, origin, 'epl').some((p) => p.id === star.id)).toBe(false);
    const copy = sold.season!.otherLeagues.laliga!.aiRosters![buyer.id].find(
      (p) => p.id === star.id,
    );
    expect(copy?.ovr).toBe(90);
    expectZeroDuplicates(sold);
  });

  it('3. retired players are never regenerated from the catalog and are purged from rosters', () => {
    const base = setupStartedSeason();
    const { origin, star } = pickHomeGrownStar(base);
    const polluted: GameState = {
      ...base,
      dynasty: { ...base.dynasty!, retiredPlayerIds: [star.id] },
    };
    const healed = enforceGlobalPlayerUniqueness(polluted);
    const roster = healed.season!.aiRosters[origin.id];
    expect(roster.some((p) => p.id === star.id)).toBe(false);
    expect(roster.length).toBe(base.season!.aiRosters[origin.id].length);
    expect(new Set(roster.map((p) => p.id)).size).toBe(roster.length);
    expect(clubViews(healed, origin, 'epl').some((p) => p.id === star.id)).toBe(false);
    expect(collectGlobalAllocatedIds(healed).has(star.id)).toBe(true);
    expectZeroDuplicates(healed);
  });

  it('4. offseason reserve promotion never clones a catalog youngster who already plays elsewhere', () => {
    const base = setupStartedSeason();
    const season = base.season!;
    const owned = userIds(base);
    const allocated = collectGlobalAllocatedIds(base);
    const eplClubNames = new Set(season.clubs.filter((c) => !c.isUser).map((c) => c.name));
    const kid = ACTIVE_PLAYERS.find(
      (p) =>
        eplClubNames.has(p.club) &&
        !allocated.has(p.id) &&
        (p.age ?? 25) <= 19 &&
        (p.potentialCap ?? 0) >= 86 &&
        p.ovr >= 76,
    );
    if (!kid) return;
    const buyer = otherLeagueClub(base, 'seriea');
    const movedSeason = addPlayerToAiClubRoster({
      season,
      targetClub: buyer,
      targetLeagueId: 'seriea',
      player: kid,
    });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const evo = runOffseasonWorldEvolution({
        userClubName: base.userClub.name,
        userLeagueId: movedSeason.leagueId,
        userStarters: base.starters,
        userBench: base.bench,
        userLeagueClubs: movedSeason.clubs,
        userAiRosters: movedSeason.aiRosters,
        otherLeagues: movedSeason.otherLeagues,
        combinedUserStats: {},
        userAllPlayerStats: {},
        seasonNumberCompleted: 1,
      });
      const holders: string[] = [];
      for (const [cid, roster] of Object.entries(evo.nextUserAiRosters)) {
        if (roster.some((p) => p.id === kid.id)) holders.push(cid);
      }
      for (const bg of Object.values(evo.nextOtherLeagues)) {
        for (const [cid, roster] of Object.entries(bg?.aiRosters ?? {})) {
          if (roster.some((p) => p.id === kid.id)) holders.push(cid);
        }
      }
      expect(holders.length).toBeLessThanOrEqual(1);
      expect(owned.has(kid.id)).toBe(false);
    }
  });

  it('5. UCL entry: league clubs, external clubs and the user squad never share a player id', () => {
    const base = setupStartedSeason();
    const { origin, star } = pickHomeGrownStar(base);
    const { state: bought } = userBuysAndGrows(base, star);
    const season = bought.season!;
    const squad = userSquad(bought);
    const userClub = season.clubs.find((c) => c.isUser)!;
    const ext = UCL_EXTERNAL_TEAMS[0];
    const extStar = ext.roster[0];
    const eplBuyer = season.clubs.find((c) => !c.isUser && c.id !== origin.id)!;

    const { ucl } = createUclTournamentState({
      userLeagueId: season.leagueId,
      userClub,
      userSquad: squad,
      userLeagueClubs: season.clubs,
      userLeagueStandings: season.standings,
      userAiRosters: season.aiRosters,
      otherLeagues: season.otherLeagues,
      excludeIds: new Set(season.departedPlayerIds ?? []),
    });
    // Pollute: UCL copy of the origin club still fields the user's player, and an external-club
    // player also sits in a league roster.
    const uclOriginRoster = ucl.aiRosters[origin.id] ?? season.aiRosters[origin.id];
    const polluted: GameState = {
      ...bought,
      season: {
        ...season,
        aiRosters: {
          ...season.aiRosters,
          [eplBuyer.id]: [...season.aiRosters[eplBuyer.id].slice(0, -1), extStar],
        },
        ucl: {
          ...ucl,
          aiRosters: {
            ...ucl.aiRosters,
            [origin.id]: [star, ...uclOriginRoster.slice(1)],
          },
        },
      },
      dynasty: {
        ...bought.dynasty!,
        uclExternalRosters: { [ext.club.id]: ext.roster.map((p) => ({ ...p })) },
      },
    };
    expect(findWorldDuplicatePlayerIds(polluted).length).toBeGreaterThan(0);

    const healed = enforceGlobalPlayerUniqueness(polluted);
    expectZeroDuplicates(healed);
    expect(userIds(healed).has(star.id)).toBe(true);
    expect(healed.season!.ucl!.aiRosters[origin.id].some((p) => p.id === star.id)).toBe(false);
    const extCount =
      (healed.dynasty!.uclExternalRosters![ext.club.id].some((p) => p.id === extStar.id) ? 1 : 0) +
      (healed.season!.aiRosters[eplBuyer.id].some((p) => p.id === extStar.id) ? 1 : 0);
    expect(extCount).toBe(1);
    expect(healed.dynasty!.uclExternalRosters![ext.club.id].length).toBe(ext.roster.length);
    // Idempotent: a clean world is returned untouched
    expect(enforceGlobalPlayerUniqueness(healed)).toBe(healed);
  });

  it('6. polluted save self-heals: user squad > grown / most recent transfer copy > original-club catalog copy, keeping 16', () => {
    const base = setupStartedSeason();
    const season = base.season!;
    const { origin, star } = pickHomeGrownStar(base);
    const catalogCopy = ACTIVE_PLAYERS.find((p) => p.id === star.id)!;
    const buyer = otherLeagueClub(base, 'bundesliga');
    const grown: Player = { ...star, ovr: 90, club: buyer.name, leagueId: 'bundesliga' };

    // (a) grown transferred copy at the buyer + stale catalog copy at the origin club
    const bg = season.otherLeagues.bundesliga!;
    const bgRosters = bg.aiRosters!;
    const originSize = season.aiRosters[origin.id].length;
    const buyerSize = bgRosters[buyer.id].length;
    // (b) a player owned by the user is also still listed by an AI club
    const owned = userSquad(base).find((p) => !p.isLegend && !p.isGenerated)!;
    const hostClub = season.clubs.find((c) => !c.isUser && c.id !== origin.id)!;
    const hostSize = season.aiRosters[hostClub.id].length;

    const polluted: GameState = {
      ...base,
      season: {
        ...season,
        departedPlayerIds: [],
        aiRosters: {
          ...season.aiRosters,
          [origin.id]: season.aiRosters[origin.id].map((p) =>
            p.id === star.id ? catalogCopy : p,
          ),
          [hostClub.id]: [
            ...season.aiRosters[hostClub.id].slice(0, -1),
            { ...owned, ovr: 60 },
          ],
        },
        otherLeagues: {
          ...season.otherLeagues,
          bundesliga: {
            ...bg,
            aiRosters: {
              ...bgRosters,
              [buyer.id]: [...bgRosters[buyer.id].slice(0, -1), grown],
            },
          },
        },
      },
    };
    expect(findWorldDuplicatePlayerIds(polluted).length).toBe(2);

    const store = new Map<string, string>();
    const fakeWindow = {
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
    const g = globalThis as unknown as { window?: unknown };
    const prevWindow = g.window;
    g.window = fakeWindow;
    let loaded: GameState;
    try {
      expect(persistGameStateToStorage(polluted)).toBe(true);
      loaded = loadSavedGameState();
    } finally {
      g.window = prevWindow;
    }

    expect(loaded.season).toBeTruthy();
    expectZeroDuplicates(loaded);
    const loadedSeason = loaded.season!;
    // grown / transferred copy wins over the original-club catalog copy
    const kept = loadedSeason.otherLeagues.bundesliga!.aiRosters![buyer.id].find(
      (p) => p.id === star.id,
    );
    expect(kept?.ovr).toBe(90);
    expect(loadedSeason.aiRosters[origin.id].some((p) => p.id === star.id)).toBe(false);
    // user squad wins over any AI copy
    expect(userIds(loaded).has(owned.id)).toBe(true);
    expect(loadedSeason.aiRosters[hostClub.id].some((p) => p.id === owned.id)).toBe(false);
    // vacated slots are refilled from globally unallocated players
    expect(loadedSeason.aiRosters[origin.id].length).toBe(originSize);
    expect(loadedSeason.aiRosters[hostClub.id].length).toBe(hostSize);
    expect(loadedSeason.otherLeagues.bundesliga!.aiRosters![buyer.id].length).toBe(buyerSize);
    expect(userSquad(loaded).length).toBe(16);
    expect(clubViews(loaded, origin, 'epl').some((p) => p.id === star.id)).toBe(false);
  });

  it('7. a fresh world has zero duplicate ids across all 5 leagues, and stays clean through an offseason', () => {
    const base = setupStartedSeason();
    expect(Object.keys(base.season!.otherLeagues).length).toBe(LEAGUES.length - 1);
    expectZeroDuplicates(base);
    const off = gameReducer(base, { type: 'ENTER_DYNASTY_OFFSEASON' });
    expectZeroDuplicates(off);
    const pool = off.dynasty!.offseason!.bosmanPool ?? [];
    const allocated = collectGlobalAllocatedIds(off);
    for (const fa of pool) {
      expect(fa.status !== 'available' || !rosterHolds(off, fa.player.id)).toBe(true);
      expect(allocated.has(fa.player.id)).toBe(true);
    }
  });
});

function rosterHolds(state: GameState, playerId: string): boolean {
  const season = state.season!;
  if (userIds(state).has(playerId)) return true;
  for (const roster of Object.values(season.aiRosters)) {
    if (roster.some((p) => p.id === playerId)) return true;
  }
  for (const bg of Object.values(season.otherLeagues)) {
    for (const roster of Object.values(bg?.aiRosters ?? {})) {
      if (roster.some((p) => p.id === playerId)) return true;
    }
  }
  return false;
}
