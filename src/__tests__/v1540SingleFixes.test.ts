import { afterEach, describe, expect, it, vi } from 'vitest';
import playersJson from '../data/activePlayers.json';
import { AI_MANAGERS_BY_CLUB_ID } from '../data/aiManagers';
import { computePositionWeightedAttributeOvr, getPlayerAttributes } from '../engine/attributeEngine';
import {
  commitAiClubPostMatchConditions,
  compactConditionMapForStorage,
  isPlayerSuspended,
  isPlayerUnavailable,
  updateSquadConditionsAfterMatch,
} from '../engine/conditionEngine';
import { ACTIVE_PLAYERS, LEAGUES, pickReplacementForAiClub } from '../engine/dataLoader';
import { LEGACY_BACKUP_KEY, LEGACY_STORAGE_KEY, loadLegacyState, saveLegacyState, wasLastLegacyWriteSaved } from '../engine/legacyEngine';
import { listSentOffPlayerIds } from '../engine/matchEventList';
import { executeUserSignFromFreeAgentPool, isAcquiredInCurrentWindow } from '../engine/rosterIntegrity';
import { executeAcademyYouthCallUp } from '../engine/youthAcademyEngine';
import { compactGameStateForStorage, createInitialState, gameReducer, loadSavedGameState } from '../store/GameContext';
import type { PlayerConditionMap } from '../types/condition';
import type { GameState } from '../types/game';
import type { MatchEvent, MatchResult } from '../types/league';
import type { Player } from '../types/player';
import { pressManagerTitle, veteranManagerTitle } from '../utils/managerTitle';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A device that holds `data`, and refuses writes once `limit` characters are on it. */
function stubDevice(data: Map<string, string>, limit = Infinity) {
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const size = [...data].reduce((sum, [key, value]) => sum + (key === k ? 0 : value.length), v.length);
      if (size > limit) throw new Error('quota');
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  };
  vi.stubGlobal('window', { localStorage: storage, sessionStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }, addEventListener: () => undefined });
  return storage;
}

function startSeason(): GameState {
  const gks = ACTIVE_PLAYERS.filter((p) => p.position === 'GK').slice(0, 2);
  const others = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK' && p.ovr >= 78 && p.ovr <= 84).slice(0, 14);
  const state: GameState = {
    ...createInitialState(),
    phase: 'league_select',
    formation: '4-3-3',
    starters: [gks[0], ...others.slice(0, 10)],
    bench: [gks[1], ...others.slice(10, 14)],
  };
  return gameReducer(state, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
}

const squadOf = (s: GameState) => [...s.starters, ...s.bench].filter((p): p is Player => p !== null);
const red = (teamId: string, p: Player, minute = 60) =>
  ({ minute, type: 'red', teamId, scorerId: p.id, scorerName: p.name }) as MatchEvent;

describe('v15.4 a red card costs the next match', () => {
  const squad = ACTIVE_PLAYERS.filter((p) => p.club === '아스널').slice(0, 16);
  const starterIds = new Set(squad.slice(0, 11).map((p) => p.id));
  const play = (map: PlayerConditionMap, sent: string[], round: number) =>
    updateSquadConditionsAfterMatch({
      squad,
      starterIds,
      minutesByPlayerId: Object.fromEntries(squad.slice(0, 11).map((p) => [p.id, 90])),
      conditionMap: map,
      competition: 'league',
      round,
      outcome: 'D',
      sentOffIds: new Set(sent),
      rng: () => 0.999,
    }).conditionMap;

  it('he sits out one match, then he is back', () => {
    const [man, mate] = [squad[3], squad[4]];
    const after = play({}, [man.id], 5);
    expect(isPlayerSuspended(after[man.id])).toBe(true);
    expect(isPlayerUnavailable(after[man.id])).toBe(true);
    expect(isPlayerUnavailable(after[mate.id])).toBe(false);
    // it survives the save, and the next match serves it
    expect(compactConditionMapForStorage(after)[man.id]?.suspendedMatches).toBe(1);
    const served = play(after, [], 6);
    expect(isPlayerSuspended(served[man.id])).toBe(false);
    expect(isPlayerUnavailable(served[man.id])).toBe(false);
  });

  it('reads the card of its own side only, extra time included', () => {
    const match = {
      events: [red('epl-ars', squad[1]), red('epl-che', squad[2])],
      extraTime: { etEvents: [red('epl-ars', squad[5], 104)] },
    } as Pick<MatchResult, 'events' | 'extraTime'>;
    expect([...listSentOffPlayerIds(match, 'epl-ars')].sort()).toEqual([squad[1].id, squad[5].id].sort());
    const map: PlayerConditionMap = {};
    const club = LEAGUES.flatMap((l) => l.clubs).find((c) => c.name === '아스널')!;
    commitAiClubPostMatchConditions({
      club,
      rawStarters: squad.slice(0, 11),
      fullClubSquad: squad,
      conditionMap: map,
      competition: 'league',
      round: 5,
      outcome: 'L',
      goalDiff: -1,
      result: { events: [red(club.id, squad[1])] },
    });
    expect(isPlayerSuspended(map[squad[1].id])).toBe(true);
  });
});

describe('v15.4 squads', () => {
  it('a youth player called up this season cannot be sold for cash in it', () => {
    let s = startSeason();
    const youth = s.season!.academyYouth![0];
    const release = squadOf(s).filter((p) => p.position !== 'GK').sort((a, b) => a.ovr - b.ovr)[0];
    const res = executeAcademyYouthCallUp(s, { youthPlayerId: youth.id, releasePlayerId: release.id });
    expect(res.promotedPlayer?.id).toBe(youth.id);
    s = res.state;
    expect(isAcquiredInCurrentWindow(s.season, youth.id)).toBe(true);
  });

  it('a club that loses its only goalkeeper gets a goalkeeper', () => {
    const club = LEAGUES.find((l) => l.id === 'epl')!.clubs[0];
    const keepers = ACTIVE_PLAYERS.filter((p) => p.club === club.name && p.position === 'GK');
    const next = pickReplacementForAiClub({
      club,
      leagueId: 'epl',
      departedPlayer: keepers[0],
      currentRoster: [],
      excludeIds: new Set(keepers.map((p) => p.id)), // no real keeper of the club is left
      round: 3,
    });
    expect(next.position).toBe('GK');
  });

  it('the free emergency keeper is always there, even when no keeper is free', () => {
    const start = startSeason();
    const field = (list: (Player | null)[]) => list.map((p) => (p?.position === 'GK' ? null : p));
    const s: GameState = {
      ...start,
      starters: field(start.starters),
      bench: field(start.bench),
      season: { ...start.season!, freeAgentPool: (start.season!.freeAgentPool ?? []).filter((p) => p.position !== 'GK') },
    };
    const { signedPlayer, state, error } = executeUserSignFromFreeAgentPool(s, { emergencyFree: true });
    expect(error).toBeUndefined();
    expect(signedPlayer?.position).toBe('GK');
    // a real keeper nobody holds (76 at most, the free-signing rule) or, when every one is taken, the stand-in
    expect(signedPlayer!.ovr).toBeGreaterThanOrEqual(66);
    expect(signedPlayer!.ovr).toBeLessThanOrEqual(76);
    expect(squadOf(state).some((p) => p.position === 'GK')).toBe(true);
  });

  it('a man who moved keeps his new club after a reload', () => {
    const start = startSeason();
    const at = 4;
    const moved: Player = { ...start.starters[at]!, club: start.userClub.name, leagueId: 'epl', acquiredVia: 'transfer', formerClubs: [start.starters[at]!.club] };
    const s: GameState = { ...start, starters: start.starters.map((p, i) => (i === at ? moved : p)) };
    stubDevice(new Map([['football_draft_game_state_v5', JSON.stringify(compactGameStateForStorage(s))]]));
    const back = squadOf(loadSavedGameState()!);
    expect(back.find((p) => p.id === moved.id)?.club).toBe(moved.club);
    for (const p of squadOf(start)) if (p.id !== moved.id) expect(back.find((q) => q.id === p.id)?.club, p.name).toBe(p.club);
  });
});

describe('v15.4 save files', () => {
  const career = JSON.stringify({ phase: 'season', note: 'new' });
  const file = (saves: Record<string, unknown>) => JSON.stringify({ exportedAt: '2026-12-31T00:00:00.000Z', saves });

  it('brings back the slots it knows, and nothing else', async () => {
    const data = new Map([['football_draft_game_state_v5', '{"note":"old"}'], ['rtt_mixed_tourney_save_v1', '{"mine":1}']]);
    stubDevice(data);
    const save = await import('../store/saveRecovery');
    const read = save.parseSaveImport(file({ football_draft_game_state_v5: career, evil_key: '{"a":1}', pitch_manager_legacy_v1: 'broken' }))!;
    expect(read.labels).toEqual(['커리어']);
    expect(Object.keys(read.saves)).toEqual(['football_draft_game_state_v5']);
    expect(save.isSaveWriteHeld()).toBe(false);
    expect(save.applySaveImport(read)).toBe(true);
    expect(save.isSaveWriteHeld()).toBe(true); // the old career in memory must not be written over it
    expect(data.get('football_draft_game_state_v5')).toBe(career);
    expect(data.get('rtt_mixed_tourney_save_v1')).toBe('{"mine":1}');
    expect(data.has('evil_key')).toBe(false);
  });

  it('refuses a file that is not a save of this game', async () => {
    const save = await import('../store/saveRecovery');
    for (const text of ['', 'hello', '[]', '{}', '{"saves":{}}', file({ other: career }), file({ football_draft_game_state_v5: '"text"' })]) {
      expect(save.parseSaveImport(text), text).toBeNull();
    }
  });

  it('puts everything back when the device has no room', async () => {
    const old = '{"note":"old"}';
    const data = new Map([['football_draft_game_state_v5', old]]);
    stubDevice(data, 120);
    const save = await import('../store/saveRecovery');
    const big = JSON.stringify({ text: 'x'.repeat(400) });
    expect(save.applySaveImport({ saves: { rtt_mixed_tourney_save_v1: '{"a":1}', football_draft_game_state_v5: big } })).toBe(false);
    expect([...data]).toEqual([['football_draft_game_state_v5', old]]);
    expect(save.isSaveWriteHeld()).toBe(false);
  });

  it('copies an unreadable hall of fame aside before a new one takes its place', () => {
    const data = new Map([[LEGACY_STORAGE_KEY, '{"broken":']]);
    stubDevice(data);
    expect(loadLegacyState().hallOfFame).toEqual([]);
    expect(data.get(LEGACY_BACKUP_KEY)).toBe('{"broken":');
  });

  it('says when a hall of fame record did not reach the device', () => {
    stubDevice(new Map());
    const empty = loadLegacyState();
    expect(saveLegacyState(empty)).toBe(true);
    expect(wasLastLegacyWriteSaved()).toBe(true);
    stubDevice(new Map(), 1);
    expect(saveLegacyState(empty)).toBe(false);
    expect(wasLastLegacyWriteSaved()).toBe(false);
  });
});

describe('v15.4 facts on screen', () => {
  const byId = new Map((playersJson as unknown as Player[]).map((p) => [p.id, p]));

  it('sixteen men play where EA FC 27 lists them, at the same OVR', () => {
    const main: Record<string, string> = {
      'act-522': 'CM', 'act-155': 'RW', 'act-704': 'LM', 'act-1208': 'RW', 'act-1162': 'CM', 'act-0585': 'LB', 'act-0162': 'CAM', 'act-1169': 'LM',
      'act-961': 'CM', 'act-1256': 'CDM', 'act-539': 'CM', 'act-371': 'CM', 'act-0697': 'ST', 'act-0309': 'CM', 'act-0673': 'LB', 'act-933': 'ST',
    };
    for (const [id, pos] of Object.entries(main)) {
      const p = byId.get(id)!;
      expect(p.mainPositions[0], p.name).toBe(pos);
      expect(computePositionWeightedAttributeOvr(p, getPlayerAttributes(p)), p.name).toBe(p.ovr);
    }
  });

  it('managers have a full name, and nobody is new after three seasons', () => {
    for (const m of Object.values(AI_MANAGERS_BY_CLUB_ID)) expect(m.name).not.toMatch(/^[A-Z]\./);
    expect(veteranManagerTitle('신임 감독')).toBe('감독');
    expect(veteranManagerTitle('홍길동')).toBe('홍길동 감독');
    expect(pressManagerTitle('신임 감독', '첼시', 2)).toBe('첼시 감독');
  });
});
