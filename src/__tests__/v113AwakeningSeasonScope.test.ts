import { describe, expect, it } from 'vitest';
import {
  applyAwakeningToPlayer,
  filterAwakenedMapToSeason,
  getThisSeasonAwakenedPlayers,
  inferAwakeningSeasonFromSnapshots,
  isAwakenedPriorSeason,
  isAwakenedThisSeason,
  isAwakeningRecordFromSeason,
} from '../engine/awakeningEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Player, PlayerAwakeningRecord } from '../types/player';

function buildSquad(): { starters: Player[]; bench: Player[] } {
  // Mid-OVR players so +4 awakenings are valid for every tier
  const pool = [...ACTIVE_PLAYERS]
    .filter((p) => !p.isLegend && p.ovr >= 74 && p.ovr <= 80)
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

function awaken(p: Player, season?: 1 | 2 | 3): Player {
  return applyAwakeningToPlayer(p, {
    originalOvr: p.ovr,
    ovrGain: 4,
    round: 12,
    competition: 'league',
    ...(season !== undefined ? { awakenedSeasonNumber: season } : {}),
    statDeltas: [],
  });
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

describe('v11.3.0 season-scoped awakening (prior-season awakeners never count as "this season")', () => {
  it('follows one awakener through Season 1 -> 2 -> 3', () => {
    const { starters } = buildSquad();
    const s1Star = awaken(starters[8], 1);
    const s2Star = awaken(starters[9], 2);
    const legacyUnstamped = awaken(starters[10]);

    // Season 1: both the stamped and the legacy unstamped record are this season's
    expect(isAwakenedThisSeason(s1Star, 1)).toBe(true);
    expect(isAwakenedThisSeason(legacyUnstamped, 1)).toBe(true);
    expect(isAwakenedPriorSeason(s1Star, 1)).toBe(false);

    // Season 2: only the Season 2 awakener is new; Season 1 ones are prior (boost kept)
    expect(isAwakenedThisSeason(s1Star, 2)).toBe(false);
    expect(isAwakenedPriorSeason(s1Star, 2)).toBe(true);
    expect(isAwakenedThisSeason(legacyUnstamped, 2)).toBe(false);
    expect(isAwakenedThisSeason(s2Star, 2)).toBe(true);
    expect(s1Star.ovr).toBe(starters[8].ovr + 4);

    // Season 3: nobody from earlier seasons leaks into this season's list
    const squad = [s1Star, s2Star, legacyUnstamped, starters[0]];
    expect(getThisSeasonAwakenedPlayers(squad, 3)).toEqual([]);
    expect(getThisSeasonAwakenedPlayers(squad, 2).map((p) => p.id)).toEqual([s2Star.id]);
    expect(squad.filter((p) => isAwakenedPriorSeason(p, 3))).toHaveLength(3);
  });

  it('filters a polluted season map down to the current season only', () => {
    const { starters } = buildSquad();
    const map: Record<string, PlayerAwakeningRecord> = {
      [starters[8].id]: awaken(starters[8], 1).awakening!,
      [starters[9].id]: awaken(starters[9], 2).awakening!,
      [starters[10].id]: awaken(starters[10]).awakening!,
    };
    expect(Object.keys(filterAwakenedMapToSeason(map, 2))).toEqual([starters[9].id]);
    expect(Object.keys(filterAwakenedMapToSeason(map, 1)).sort()).toEqual(
      [starters[8].id, starters[10].id].sort(),
    );
    expect(isAwakeningRecordFromSeason(null, 1)).toBe(false);
  });

  it('infers the season of an unstamped record from frozen end-of-season snapshots', () => {
    const { starters } = buildSquad();
    const legacy = awaken(starters[10]);
    const repaired = inferAwakeningSeasonFromSnapshots(legacy.id, legacy.awakening!, [
      { seasonNumber: 2, startersSnapshot: [{ id: legacy.id, awakening: legacy.awakening }] },
      { seasonNumber: 1, startersSnapshot: [{ id: 'someone-else' }] },
    ]);
    expect(repaired.awakenedSeasonNumber).toBe(2);
    const untouched = inferAwakeningSeasonFromSnapshots(legacy.id, legacy.awakening!, []);
    expect(untouched.awakenedSeasonNumber).toBeUndefined();
  });

  it('reloading a Season 2 save does not put Season 1 awakeners back into this season (boost kept)', () => {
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

    const s1Stamped = awaken(starters[8], 1);
    const s1LegacyUnstamped = awaken(starters[9]);
    const s2New = awaken(starters[10], 2);
    const nextStarters = [...st.starters];
    nextStarters[8] = s1Stamped;
    nextStarters[9] = s1LegacyUnstamped;
    nextStarters[10] = s2New;

    const season2: GameState = {
      ...st,
      phase: 'season',
      starters: nextStarters,
      season: {
        ...st.season!,
        seasonNumber: 2,
        // Polluted by an earlier buggy reload: Season 1 awakeners sit in the season map
        awakenedPlayers: {
          [s1Stamped.id]: s1Stamped.awakening!,
          [s1LegacyUnstamped.id]: s1LegacyUnstamped.awakening!,
          [s2New.id]: s2New.awakening!,
        },
      },
      dynasty: {
        ...st.dynasty!,
        currentSeasonNumber: 2,
        isDynastyContinuation: true,
        lifetimeAwakenedPlayerIds: [s1Stamped.id, s1LegacyUnstamped.id],
      },
    };

    const raw = JSON.stringify(compactGameStateForStorage(season2));
    const reloaded = withLocalStorage(raw, () => loadSavedGameState());

    expect(Object.keys(reloaded.season?.awakenedPlayers ?? {})).toEqual([s2New.id]);
    const byId = new Map(
      [...reloaded.starters, ...reloaded.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => [p.id, p]),
    );
    // Permanent boosts survive the reload
    expect(byId.get(s1Stamped.id)?.ovr).toBe(starters[8].ovr + 4);
    expect(byId.get(s1LegacyUnstamped.id)?.ovr).toBe(starters[9].ovr + 4);
    expect(byId.get(s2New.id)?.ovr).toBe(starters[10].ovr + 4);
    // ...and only the Season 2 awakener is "this season"
    const squad = Array.from(byId.values());
    expect(getThisSeasonAwakenedPlayers(squad, 2).map((p) => p.id)).toEqual([s2New.id]);

    // Reload again in Season 3: nobody is "this season"
    const season3: GameState = {
      ...reloaded,
      season: { ...reloaded.season!, seasonNumber: 3, awakenedPlayers: reloaded.season!.awakenedPlayers },
      dynasty: {
        ...reloaded.dynasty!,
        currentSeasonNumber: 3,
        lifetimeAwakenedPlayerIds: [s1Stamped.id, s1LegacyUnstamped.id, s2New.id],
      },
    };
    const reloaded3 = withLocalStorage(
      JSON.stringify(compactGameStateForStorage(season3)),
      () => loadSavedGameState(),
    );
    expect(Object.keys(reloaded3.season?.awakenedPlayers ?? {})).toEqual([]);
    const squad3 = [...reloaded3.starters, ...reloaded3.bench].filter(
      (p): p is Player => p !== null,
    );
    expect(getThisSeasonAwakenedPlayers(squad3, 3)).toEqual([]);
    expect(squad3.filter((p) => isAwakenedPriorSeason(p, 3))).toHaveLength(3);
  });
});
