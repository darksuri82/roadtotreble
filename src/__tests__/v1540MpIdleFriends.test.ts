import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMpLeagueHost } from '../components/multiplayer/league/useMpLeagueHost';
import type { MpLeagueHostApi } from '../components/multiplayer/league/useMpLeagueHost';
import {
  buildAutoPick,
  collectTakenIds,
  draftRoundOf,
  rebuildSquadFromPicks,
  rollCandidates,
  snakePickerId,
  spinSharedRoll,
  totalSnakePicks,
} from '../engine/mpLeagueDraft';
import { buildMpLeagueLive, createMpLeagueSeason, mpHumanClubId, mpLeagueWaitStepKey } from '../engine/mpLeagueEngine';
import { createMatchRng } from '../engine/matchSeed';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { MpLeagueHostState, MpLeagueHuman, MpLeagueLive, MpLeaguePickRow, MpSquadInput } from '../types/mpLeague';
import {
  getMpLeagueWaitRemainingMs,
  MP_LEAGUE_FORCE_AFTER_MS,
  MP_LEAGUE_WAIT_MAX_MS,
  normalizeMpLeagueSettings,
} from '../types/mpLeague';
import type { MpRoomPlayerRow, MpRoomRow } from '../types/multiplayer';
import type { Player } from '../types/player';

/** the hook runs outside a screen: one render, effects at once */
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useRef: (current: unknown) => ({ current }),
  useState: (first: unknown) => [typeof first === 'function' ? (first as () => unknown)() : first, () => undefined],
  useCallback: (run: unknown) => run,
  useEffect: (run: () => void) => void run(),
}));

const stored = vi.hoisted(() => ({ season: null as unknown }));
vi.mock('../services/mpLeagueService', async (load) => ({
  ...(await load<typeof import('../services/mpLeagueService')>()),
  broadcastLeagueEvent: () => undefined,
  completeLeagueAction: async () => ({ error: null }),
  fetchPendingLeagueActions: async () => [],
  loadHostLeagueState: async () => stored.season,
  publishLeagueLive: async () => ({ error: null }),
  saveHostLeagueState: async () => undefined,
  updateLeaguePayload: async () => ({ error: null }),
}));

const POOL = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'] as const;
const humans: MpLeagueHuman[] = [0, 1].map((i) => ({
  playerId: `p${i + 1}`,
  clubId: mpHumanClubId(i),
  nickname: `감독${i + 1}`,
  avatar: DEFAULT_MANAGER_AVATAR,
  profile: { name: `FC 친구${i + 1}`, shortName: `F${i + 1}`, primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' as const },
  managerTraitId: 'big_game_hunter',
}));

function draftSquads(): Record<string, MpSquadInput> {
  const rng = createMatchRng('v1540-draft');
  const order = humans.map((h) => h.playerId);
  const picks: MpLeaguePickRow[] = [];
  let roll: ReturnType<typeof spinSharedRoll> = [];
  for (let pickNo = 0; pickNo < totalSnakePicks(order.length); pickNo += 1) {
    const pickerId = snakePickerId(pickNo, order)!;
    const board = rebuildSquadFromPicks(picks, pickerId);
    const takenIds = collectTakenIds(picks);
    const at = { formation: '4-3-3' as const, starters: board.starters, bench: board.bench, takenIds, allowedLeagueIds: [...POOL], rng };
    if (pickNo % order.length === 0) roll = spinSharedRoll({ ...at, playerCount: order.length });
    const pick = buildAutoPick({ ...at, shownCandidates: rollCandidates(roll, takenIds) })!;
    picks.push({
      room_id: 'room',
      draft_generation: 1,
      pick_no: pickNo,
      player_ref: pick.player.id,
      picker_id: pickerId,
      player_json: pick,
      created_at: `r${draftRoundOf(pickNo, order.length)}`,
    });
  }
  return Object.fromEntries(
    humans.map((h) => {
      const board = rebuildSquadFromPicks(picks, h.playerId);
      const own = (list: (Player | null)[]) => list.filter((p): p is Player => p !== null);
      return [h.clubId, { managerTraitId: h.managerTraitId, formation: '4-3-3', tactic: 'balanced', starters: own(board.starters), bench: own(board.bench) }];
    }),
  );
}

/** The host loop run outside React (the fake hooks above stand in for it). */
const mountHost = useMpLeagueHost;

/** A room whose two managers are connected and never answer anything. */
function openRoom(): { api: MpLeagueHostApi; live: () => MpLeagueLive; seen: { key: string; at: number }[] } {
  const squads = draftSquads();
  const season: MpLeagueHostState = createMpLeagueSeason({
    roomId: 'room',
    seasonKey: 's1540',
    settings: normalizeMpLeagueSettings({ leagueId: 'bundesliga', uclEnabled: true }),
    draftLeaguePool: [...POOL],
    humans,
    squads,
    rng: createMatchRng('v1540-season'),
  });
  stored.season = season;
  const seen: { key: string; at: number }[] = [];
  const inputs = {
    enabled: true,
    room: { id: 'room', host_player_id: 'p1', settings: {} } as unknown as MpRoomRow,
    players: humans.map((h) => ({ player_id: h.playerId, activity: {} }) as unknown as MpRoomPlayerRow),
    onlinePlayerIds: humans.map((h) => h.playerId),
    live: buildMpLeagueLive(season, squads) as MpLeagueLive | null,
    picks: [],
    changeRef: { current: 0 },
    onHostLiveCommitted: (live: MpLeagueLive) => {
      inputs.live = live;
      const key = 'key' in live.flow ? live.flow.key : live.flow.kind;
      if (seen[seen.length - 1]?.key !== key) seen.push({ key, at: Date.now() });
    },
  };
  const api = mountHost(inputs);
  return { api, live: () => inputs.live!, seen };
}

beforeEach(() => {
  vi.useFakeTimers();
  const timers = { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
  vi.stubGlobal('window', timers);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const MINUTE = 60_000;

describe('v15.4 the multi league plays on when friends are connected but do not answer', () => {
  it('a whole season reaches its end, and no step holds the room longer than its limit', async () => {
    const room = openRoom();
    for (let m = 0; m < 240 && room.live().flow.kind !== 'done'; m += 1) await vi.advanceTimersByTimeAsync(MINUTE);
    expect(room.live().flow.kind).toBe('done');
    const kinds = new Set(room.seen.map((s) => s.key.replace(/[-:].*$/, '')));
    expect([...kinds]).toEqual(expect.arrayContaining(['event', 'transfer', 'h2h']));
    for (const [i, step] of room.seen.entries()) {
      const next = room.seen[i + 1];
      if (!next || step.key === 'auto' || step.key === 'h2h') continue;
      expect(next.at - step.at, step.key).toBeLessThanOrEqual(MP_LEAGUE_WAIT_MAX_MS.transfer + 2000);
    }
  }, 120_000);

  it('the host can play on sooner, and only from the step that was forced', async () => {
    const room = openRoom();
    for (let m = 0; m < 200 && room.live().flow.kind !== 'event'; m += 1) await vi.advanceTimersByTimeAsync(5000);
    const flow = room.live().flow as { kind: 'event'; key: string };
    expect(flow.kind).toBe('event');
    await vi.advanceTimersByTimeAsync(MP_LEAGUE_FORCE_AFTER_MS);
    expect(room.live().flow).toEqual(flow);
    // the clock every screen counts from is the moment the room got there
    const left = getMpLeagueWaitRemainingMs('event', room.live().waitSince, Date.now());
    expect(left).toBeLessThanOrEqual(MP_LEAGUE_WAIT_MAX_MS.event - MP_LEAGUE_FORCE_AFTER_MS);
    room.api.forceWaitStep('event-r999');
    await vi.advanceTimersByTimeAsync(800);
    expect(room.live().flow).toEqual(flow);
    room.api.forceWaitStep(flow.key);
    await vi.advanceTimersByTimeAsync(800);
    expect(room.live().flow.kind).not.toBe('event');
  }, 60_000);
});

describe('v15.4 the countdown of a waiting step', () => {
  it('counts down from the limit, never below zero, and says nothing without a start', () => {
    expect(getMpLeagueWaitRemainingMs('transfer', 1000, 1000)).toBe(300_000);
    expect(getMpLeagueWaitRemainingMs('transfer', 1000, 61_000)).toBe(240_000);
    expect(getMpLeagueWaitRemainingMs('transfer', 1000, 999_999)).toBe(0);
    expect(getMpLeagueWaitRemainingMs('transfer', 5000, 1000)).toBe(300_000); // a friend's clock behind the host's
    expect(getMpLeagueWaitRemainingMs('summary', null, 1000)).toBeNull();
    expect(getMpLeagueWaitRemainingMs('summary', undefined, 1000)).toBeNull();
  });

  it('a new step starts a new count, the same step does not', () => {
    const at = (flow: MpLeagueHostState['flow'], h2hLive: unknown = null) =>
      mpLeagueWaitStepKey({ flow, h2hLive } as Pick<MpLeagueHostState, 'flow' | 'h2hLive'>);
    expect(at({ kind: 'auto' })).toBe('auto');
    expect(at({ kind: 'event', key: 'event-r3' })).toBe('event:event-r3');
    expect(at({ kind: 'transfer', key: 'transfer-w1' })).not.toBe(at({ kind: 'transfer', key: 'transfer-w2' }));
    const spec = { key: 'r5' };
    expect(at({ kind: 'h2h' }, { spec, match: null })).toBe('h2h:r5:pre');
    expect(at({ kind: 'h2h' }, { spec, match: { phase: 'halftime' } })).not.toBe(at({ kind: 'h2h' }, { spec, match: null }));
  });
});
