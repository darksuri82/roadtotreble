import { describe, expect, it } from 'vitest';
import {
  applyAwakeningToPlayer,
  dropForeignAwakeningFromUserPlayer,
  isAwakenedPriorSeason,
  isEligibleForFocusedDevelopment,
  isForeignAwakeningRecord,
  stripAwakeningForOtherClub,
  stripAwakeningFromOtherClubRosters,
} from '../engine/awakeningEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  evaluatePlayerOffseasonEvolution,
  evaluateProspectBreakoutScore,
  getPlayerAge,
  getPlayerPotentialCap,
  OTHER_CLUB_NATURAL_GROWTH_MAX,
  PROSPECT_BREAKOUT_MAX_GAIN,
  PROSPECT_BREAKOUT_MAX_PER_SEASON,
  PROSPECT_BREAKOUT_MIN_GAIN,
  runOffseasonWorldEvolution,
} from '../engine/dynastyAgingEngine';
import { computeOffseasonFinanceSummary } from '../engine/offseasonEngine';
import {
  advanceOtherLeaguesToProgress,
  createOtherLeaguesState,
} from '../engine/otherLeaguesEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState, OtherLeagueSeasonState } from '../types/game';
import type { LeagueId, PlayerSeasonStats } from '../types/league';
import type { Player, PlayerAwakeningRecord } from '../types/player';

function lcg(seed0: number): () => number {
  let seed = seed0;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function buildSquad(): { starters: Player[]; bench: Player[] } {
  const pool = [...ACTIVE_PLAYERS]
    .filter((p) => !p.isLegend && p.ovr >= 74 && p.ovr <= 80 && getPlayerAge(p) >= 23)
    .sort((a, b) => b.ovr - a.ovr);
  const gks = pool.filter((p) => p.position === 'GK').slice(0, 2);
  const dfs = pool.filter((p) => p.position === 'DF').slice(0, 6);
  const mfs = pool.filter((p) => p.position === 'MF').slice(0, 5);
  const fws = pool.filter((p) => p.position === 'FW').slice(0, 3);
  return {
    starters: [gks[0], dfs[0], dfs[1], dfs[2], dfs[3], mfs[0], mfs[1], mfs[2], fws[0], fws[1], fws[2]],
    bench: [gks[1], dfs[4], dfs[5], mfs[3], mfs[4]],
  };
}

/** Awakening created by the user's training ground (real match round). */
function userAwaken(p: Player, season?: 1 | 2 | 3): Player {
  return applyAwakeningToPlayer(p, {
    originalOvr: p.ovr,
    ovrGain: 4,
    round: 12,
    competition: 'league',
    ...(season !== undefined ? { awakenedSeasonNumber: season } : {}),
    statDeltas: [],
  });
}

/** Pre-v11.5 other-club offseason breakout record carried in by a signing. */
function foreignGrown(p: Player, gain: number, stamped?: 1 | 2 | 3): Player {
  const record: PlayerAwakeningRecord = {
    originalOvr: p.ovr,
    ovrGain: gain,
    round: 0,
    competition: 'league',
    ...(stamped !== undefined ? { awakenedSeasonNumber: stamped } : {}),
    statDeltas: [],
  };
  return { ...p, ovr: p.ovr + gain, att: p.att + gain, awakening: record };
}

function makeStats(player: Player, overrides: Partial<PlayerSeasonStats>): PlayerSeasonStats {
  return {
    playerId: player.id,
    playerName: player.name,
    teamId: 'c',
    teamName: 'C',
    teamShortName: 'C',
    teamPrimaryColor: '#000',
    teamSecondaryColor: '#fff',
    isUserTeam: false,
    position: player.position,
    mainPositions: player.mainPositions,
    ovr: player.ovr,
    appearances: 34,
    starts: 34,
    subAppearances: 0,
    minutesPlayed: 3000,
    goals: 0,
    assists: 0,
    xgSum: 0,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: 0,
    avgRating: 6.8,
    ...overrides,
  } as PlayerSeasonStats;
}

function withLocalStorage<T>(raw: string, fn: () => T): T {
  const store = new Map<string, string>();
  store.set('football_draft_game_state_v5', raw);
  const prevWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() {
          return store.size;
        },
      },
    },
    configurable: true,
    writable: true,
  });
  try {
    return fn();
  } finally {
    Object.defineProperty(globalThis, 'window', {
      value: prevWindow,
      configurable: true,
      writable: true,
    });
  }
}

/** Full real-match season for all 5 leagues (EPL acts as the user's league). */
function simulateWorld(seed: number, ownedIds: Set<string>) {
  const rng = lcg(seed);
  const otherLeagues = advanceOtherLeaguesToProgress(
    createOtherLeaguesState('epl', ownedIds, rng),
    38,
    38,
    rng,
    ownedIds,
  );
  const epl = advanceOtherLeaguesToProgress(
    createOtherLeaguesState('laliga', ownedIds, rng),
    38,
    38,
    rng,
    ownedIds,
  ).epl as OtherLeagueSeasonState;
  return { rng, otherLeagues, epl };
}

describe('v11.5.0 awakening is the user-club-only system', () => {
  it('tells user-created records from foreign offseason-breakout records', () => {
    const base = ACTIVE_PLAYERS.find((p) => !p.isLegend && p.ovr === 78)!;
    expect(isForeignAwakeningRecord(userAwaken(base, 1).awakening)).toBe(false);
    expect(isForeignAwakeningRecord(userAwaken(base).awakening)).toBe(false);
    expect(isForeignAwakeningRecord(foreignGrown(base, 5).awakening)).toBe(true);
    expect(isForeignAwakeningRecord(foreignGrown(base, 5, 1).awakening)).toBe(true);
    expect(isForeignAwakeningRecord(undefined)).toBe(false);
  });

  it('a signing who grew at another club is not an owned awakener and can be developed by us', () => {
    const base = ACTIVE_PLAYERS.find((p) => !p.isLegend && p.ovr === 80)!;
    const bought = dropForeignAwakeningFromUserPlayer(foreignGrown(base, 5));
    expect(bought.awakening).toBeUndefined();
    expect(bought.awakeningSpent).toBeUndefined();
    expect(bought.ovr).toBe(base.ovr + 5); // grown stats stay
    expect(isAwakenedPriorSeason(bought, 2)).toBe(false);
    expect(isAwakenedPriorSeason(bought, 3)).toBe(false);
    expect(isEligibleForFocusedDevelopment(bought, {})).toBe(true);

    // Existing OVR <= 89 rule still applies
    const tooGood = dropForeignAwakeningFromUserPlayer(foreignGrown({ ...base, ovr: 85 }, 5));
    expect(tooGood.ovr).toBe(90);
    expect(isEligibleForFocusedDevelopment(tooGood, {})).toBe(false);

    // The user's own awakener is untouched by the same repair
    const own = userAwaken(base, 1);
    expect(dropForeignAwakeningFromUserPlayer(own)).toBe(own);
  });

  it('a user-awakened player sold to another club keeps stats, loses the ember, stays lifetime-locked', () => {
    const base = ACTIVE_PLAYERS.find((p) => !p.isLegend && p.ovr === 78)!;
    const own = userAwaken(base, 1);
    const sold = stripAwakeningForOtherClub(own);
    expect(sold.awakening).toBeUndefined();
    expect(sold.awakeningSpent).toBe(true);
    expect(sold.ovr).toBe(own.ovr);
    expect(sold.att).toBe(own.att);
    // Re-signed later: not an owned awakener, and cannot be awakened a second time
    expect(isAwakenedPriorSeason(sold, 2)).toBe(false);
    expect(isEligibleForFocusedDevelopment(sold, {})).toBe(false);

    const foreign = stripAwakeningForOtherClub(foreignGrown(base, 5));
    expect(foreign.awakening).toBeUndefined();
    expect(foreign.awakeningSpent).toBeUndefined();

    const rosters = { a: [own, base], b: [base] };
    const swept = stripAwakeningFromOtherClubRosters(rosters);
    expect(swept.a.every((p) => !p.awakening)).toBe(true);
    expect(swept.b).toBe(rosters.b);
    expect(stripAwakeningFromOtherClubRosters({ b: [base] })).toEqual({ b: [base] });
  });

  it('foreign records earn no awakening upkeep discount', () => {
    const baseSquad = ACTIVE_PLAYERS.filter((p) => p.ovr === 80).slice(0, 16);
    const rec = (round: number): PlayerAwakeningRecord => ({
      originalOvr: 80,
      ovrGain: 6,
      round,
      competition: 'league',
      statDeltas: [],
    });
    const finance = (round: number) =>
      computeOffseasonFinanceSummary({
        leagueRank: 5,
        leagueSize: 20,
        cup: null,
        ucl: null,
        squad: baseSquad.map((p, i) => (i < 2 ? { ...p, ovr: 86, awakening: rec(round) } : p)),
        carryOverCashM: 100,
      });
    expect(finance(25).awakeningUpkeepDiscountM).toBeGreaterThan(0);
    expect(finance(0).awakeningUpkeepDiscountM).toBe(0);
  });

  it('old save: keeps the user awakeners, converts foreign-origin records to plain grown stats', () => {
    const { starters, bench } = buildSquad();
    let st: GameState = {
      ...createInitialState(),
      phase: 'league_select',
      formation: '4-3-3',
      starters,
      bench,
    };
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    expect(st.season).not.toBeNull();

    const ownStamped = userAwaken(starters[8], 1);
    const ownLegacy = userAwaken(starters[9]);
    const foreignRaw = foreignGrown(starters[10], 5);
    const foreignStamped = foreignGrown(bench[3], 4, 1); // stamped by an earlier snapshot repair
    const nextStarters = [...st.starters];
    nextStarters[8] = ownStamped;
    nextStarters[9] = ownLegacy;
    nextStarters[10] = foreignRaw;
    const nextBench = [...st.bench];
    nextBench[3] = foreignStamped;

    const season2: GameState = {
      ...st,
      phase: 'season',
      starters: nextStarters,
      bench: nextBench,
      season: { ...st.season!, seasonNumber: 2, awakenedPlayers: {} },
      dynasty: {
        ...st.dynasty!,
        currentSeasonNumber: 2,
        isDynastyContinuation: true,
        // Pre-v11.5 offseason added every squad member carrying a record, signings included
        lifetimeAwakenedPlayerIds: [ownStamped.id, ownLegacy.id, foreignRaw.id, foreignStamped.id],
      },
    };

    const reloaded = withLocalStorage(JSON.stringify(compactGameStateForStorage(season2)), () =>
      loadSavedGameState(),
    );
    const byId = new Map(
      [...reloaded.starters, ...reloaded.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => [p.id, p]),
    );

    // User awakenings survive untouched
    expect(byId.get(ownStamped.id)?.awakening?.ovrGain).toBe(4);
    expect(byId.get(ownLegacy.id)?.awakening?.ovrGain).toBe(4);
    expect(byId.get(ownStamped.id)?.ovr).toBe(starters[8].ovr + 4);
    expect(byId.get(ownLegacy.id)?.ovr).toBe(starters[9].ovr + 4);

    // Foreign-origin records are gone, the OVR they brought stays
    for (const [foreign, base, gain] of [
      [foreignRaw, starters[10], 5],
      [foreignStamped, bench[3], 4],
    ] as const) {
      const after = byId.get(foreign.id)!;
      expect(after.awakening).toBeUndefined();
      expect(after.awakeningSpent).toBeUndefined();
      expect(after.ovr).toBe(base.ovr + gain);
      expect(isAwakenedPriorSeason(after, 2)).toBe(false);
      expect(isEligibleForFocusedDevelopment(after, reloaded.season?.awakenedPlayers)).toBe(true);
    }
    expect([...(reloaded.dynasty?.lifetimeAwakenedPlayerIds ?? [])].sort()).toEqual(
      [ownStamped.id, ownLegacy.id].sort(),
    );
    const squad = Array.from(byId.values());
    expect(squad.filter((p) => p.awakening).map((p) => p.id).sort()).toEqual(
      [ownStamped.id, ownLegacy.id].sort(),
    );
  });
});

describe('v11.5.0 other-club prospect breakout: rare and performance-based', () => {
  const prospect = {
    age: 19,
    ovr: 80,
    potentialCap: 90,
    position: 'FW',
    isLegend: false,
  } as Player;

  it('qualifies only true high-potential prospects who were genuinely used well', () => {
    const great = makeStats(prospect, { avgRating: 7.45, goals: 18, assists: 9 });
    expect(evaluateProspectBreakoutScore(prospect, great)).not.toBeNull();
    expect(
      evaluateProspectBreakoutScore(
        { ...prospect, position: 'DF' },
        makeStats(prospect, { avgRating: 7.05, cleanSheets: 17 }),
      ),
    ).not.toBeNull();

    expect(evaluateProspectBreakoutScore(prospect, undefined)).toBeNull();
    expect(evaluateProspectBreakoutScore({ ...prospect, age: 22 }, great)).toBeNull();
    expect(evaluateProspectBreakoutScore({ ...prospect, potentialCap: 84 }, great)).toBeNull();
    expect(evaluateProspectBreakoutScore({ ...prospect, ovr: 88 }, great)).toBeNull(); // no room for +4
    expect(evaluateProspectBreakoutScore({ ...prospect, isLegend: true }, great)).toBeNull();
    expect(
      evaluateProspectBreakoutScore(prospect, makeStats(prospect, { ...great, appearances: 9 })),
    ).toBeNull();
    expect(
      evaluateProspectBreakoutScore(prospect, makeStats(prospect, { avgRating: 6.9, goals: 6, assists: 4 })),
    ).toBeNull();
    expect(
      evaluateProspectBreakoutScore(
        { ...prospect, position: 'DF' },
        makeStats(prospect, { avgRating: 6.7, cleanSheets: 16 }),
      ),
    ).toBeNull();
  });

  it('caps other-club natural growth at +3 even after an elite season', () => {
    const kid = ACTIVE_PLAYERS.find(
      (p) => !p.isLegend && getPlayerAge(p) <= 18 && getPlayerPotentialCap(p) - p.ovr >= 7,
    )!;
    const elite = makeStats(kid, { avgRating: 7.9, goals: 25, assists: 12 });
    for (let seed = 1; seed <= 25; seed += 1) {
      const capped = evaluatePlayerOffseasonEvolution({
        player: kid,
        clubId: 'c',
        clubName: 'C',
        seasonStats: elite,
        maxGrowthDelta: OTHER_CLUB_NATURAL_GROWTH_MAX,
        rng: lcg(seed),
      });
      expect(capped.change.ovrDelta).toBeGreaterThanOrEqual(1);
      expect(capped.change.ovrDelta).toBeLessThanOrEqual(3);
    }
  });

  it('never hands out awakening records; 0-1 breakout per league, only for qualifying prospects', () => {
    const { starters, bench } = buildSquad();
    const ownedIds = new Set([...starters, ...bench].map((p) => p.id));
    let totalBreakouts = 0;

    for (const seed of [11, 23, 37, 59]) {
      const { rng, otherLeagues, epl } = simulateWorld(seed, ownedIds);

      // Legacy state: one other-club player with a foreign record, one sold user awakener
      const eplRosters: Record<string, Player[]> = {};
      for (const [cid, roster] of Object.entries(epl.aiRosters ?? {})) eplRosters[cid] = [...roster];
      const young = Object.values(eplRosters)
        .flat()
        .filter((p) => !p.isLegend && getPlayerAge(p) >= 23 && getPlayerAge(p) <= 27 && p.ovr <= 84);
      const legacyForeignId = young[0].id;
      const soldUserAwakenerId = young[1].id;
      for (const [cid, roster] of Object.entries(eplRosters)) {
        eplRosters[cid] = roster.map((p) =>
          p.id === legacyForeignId
            ? foreignGrown(p, 4)
            : p.id === soldUserAwakenerId
              ? userAwaken(p, 1)
              : p,
        );
      }

      const prevById = new Map<string, Player>();
      const statsById = new Map<string, PlayerSeasonStats>();
      const leagueByClubId = new Map<string, LeagueId>();
      const collect = (lid: LeagueId, lg: OtherLeagueSeasonState, rosters: Record<string, Player[]>) => {
        for (const c of lg.clubs) leagueByClubId.set(c.id, lid);
        for (const roster of Object.values(rosters)) for (const p of roster) prevById.set(p.id, p);
        for (const [id, s] of Object.entries(lg.playerStats ?? {})) statsById.set(id, s);
      };
      collect('epl', epl, eplRosters);
      for (const [lid, lg] of Object.entries(otherLeagues) as [LeagueId, OtherLeagueSeasonState][]) {
        collect(lid, lg, lg.aiRosters ?? {});
      }

      const evo = runOffseasonWorldEvolution({
        userClubName: '테스트 FC',
        userLeagueId: 'epl',
        userStarters: starters,
        userBench: bench,
        userLeagueClubs: epl.clubs,
        userAiRosters: eplRosters,
        otherLeagues,
        combinedUserStats: {},
        userAllPlayerStats: epl.playerStats ?? {},
        seasonNumberCompleted: 1,
        rng,
      });

      const nextPlayers: Player[] = [
        ...Object.values(evo.nextUserAiRosters).flat(),
        ...Object.values(evo.nextOtherLeagues).flatMap((lg) =>
          Object.values(lg?.aiRosters ?? {}).flat(),
        ),
      ];
      expect(nextPlayers.length).toBeGreaterThan(900);

      // 1) No other-club player carries an awakening record
      expect(nextPlayers.filter((p) => p.awakening)).toEqual([]);
      const legacyForeign = nextPlayers.find((p) => p.id === legacyForeignId);
      const soldUserAwakener = nextPlayers.find((p) => p.id === soldUserAwakenerId);
      expect(legacyForeign).toBeDefined();
      expect(soldUserAwakener).toBeDefined();
      expect(legacyForeign!.awakeningSpent).toBeUndefined();
      expect(soldUserAwakener!.awakeningSpent).toBe(true);
      // Grown stats survive the strip (prime-age players never lose more than 1 here)
      expect(legacyForeign!.ovr).toBeGreaterThanOrEqual(prevById.get(legacyForeignId)!.ovr - 1);
      expect(soldUserAwakener!.ovr).toBeGreaterThanOrEqual(prevById.get(soldUserAwakenerId)!.ovr - 1);

      // 2) Breakout count: 0-1 per league, a handful per season
      const breakouts = evo.report.worldYouthBreakouts.filter((b) => b.isAiBreakout);
      expect(breakouts.length).toBeLessThanOrEqual(PROSPECT_BREAKOUT_MAX_PER_SEASON);
      const perLeague = new Map<LeagueId, number>();
      for (const b of breakouts) {
        const lid = leagueByClubId.get(b.clubId)!;
        expect(lid).toBeDefined();
        perLeague.set(lid, (perLeague.get(lid) ?? 0) + 1);
      }
      for (const count of perLeague.values()) expect(count).toBe(1);
      totalBreakouts += breakouts.length;

      // 3) Only qualifying prospects break out: +4..+6, capped at potential
      const breakoutIds = new Set(breakouts.map((b) => b.playerId));
      for (const b of breakouts) {
        const prev = prevById.get(b.playerId)!;
        expect(getPlayerAge(prev)).toBeLessThanOrEqual(21);
        expect(getPlayerPotentialCap(prev)).toBeGreaterThanOrEqual(85);
        expect(evaluateProspectBreakoutScore(prev, statsById.get(b.playerId))).not.toBeNull();
        expect(statsById.get(b.playerId)!.appearances).toBeGreaterThanOrEqual(20);
        expect(b.oldOvr).toBe(prev.ovr);
        expect(b.ovrDelta).toBeGreaterThanOrEqual(PROSPECT_BREAKOUT_MIN_GAIN);
        expect(b.ovrDelta).toBeLessThanOrEqual(PROSPECT_BREAKOUT_MAX_GAIN);
        expect(b.newOvr).toBeLessThanOrEqual(getPlayerPotentialCap(prev));
        expect(nextPlayers.find((p) => p.id === b.playerId)?.ovr).toBe(b.newOvr);
        expect(b.reason).not.toMatch(/AI|봇|컴퓨터|각성/);
      }

      // 4) Everyone else: natural growth only (<= +3), promoted reserves included
      const catalogById = new Map(ACTIVE_PLAYERS.map((p) => [p.id, p]));
      for (const p of nextPlayers) {
        if (breakoutIds.has(p.id)) continue;
        const prev = prevById.get(p.id) ?? catalogById.get(p.id);
        if (!prev) continue;
        expect(p.ovr - prev.ovr).toBeLessThanOrEqual(OTHER_CLUB_NATURAL_GROWTH_MAX);
      }
    }

    // Rare, but it does happen
    expect(totalBreakouts).toBeGreaterThan(0);
    expect(totalBreakouts).toBeLessThanOrEqual(4 * PROSPECT_BREAKOUT_MAX_PER_SEASON);
  });

  it('no breakout at all when nobody has a real season behind him', () => {
    const { starters, bench } = buildSquad();
    const ownedIds = new Set([...starters, ...bench].map((p) => p.id));
    const rng = lcg(42);
    const otherLeagues = createOtherLeaguesState('epl', ownedIds, rng);
    const epl = createOtherLeaguesState('laliga', ownedIds, rng).epl as OtherLeagueSeasonState;
    const evo = runOffseasonWorldEvolution({
      userClubName: '테스트 FC',
      userLeagueId: 'epl',
      userStarters: starters,
      userBench: bench,
      userLeagueClubs: epl.clubs,
      userAiRosters: epl.aiRosters ?? {},
      otherLeagues,
      combinedUserStats: {},
      userAllPlayerStats: {},
      seasonNumberCompleted: 1,
      rng,
    });
    expect(evo.report.worldYouthBreakouts.filter((b) => b.isAiBreakout)).toEqual([]);
  });
});
