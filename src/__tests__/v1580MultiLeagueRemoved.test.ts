import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { joinRoomByCode, loadActiveRoomCode, saveActiveRoomCode } from '../services/multiplayerService';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import { getMpBreakWaitRemainingMs, MP_BREAK_WAIT_MAX_MS } from '../types/multiplayer';

/** The rooms table as the server answers it; every write is noted. */
const db = vi.hoisted(() => ({ room: null as Record<string, unknown> | null, players: [] as unknown[], writes: [] as string[] }));
vi.mock('../lib/supabaseClient', () => {
  const from = (table: string) => {
    const row = () => (table === 'mp_rooms' ? db.room : null);
    const q: Record<string, unknown> = {
      then: (done: (v: unknown) => unknown) => done({ data: table === 'mp_room_players' ? db.players : row(), error: null }),
      single: async () => ({ data: row(), error: null }),
      maybeSingle: async () => ({ data: row(), error: null }),
    };
    for (const k of ['select', 'eq', 'order', 'limit', 'neq', 'in']) q[k] = () => q;
    for (const k of ['insert', 'update', 'upsert', 'delete']) {
      q[k] = () => {
        db.writes.push(`${k} ${table}`);
        return q;
      };
    }
    return q;
  };
  return { isSupabaseConfigured: true, getSupabaseClient: () => ({ from }) };
});

const store = new Map<string, string>();
const join = (code: string) =>
  joinRoomByCode({
    code,
    playerId: 'me',
    nickname: '감독',
    avatar: DEFAULT_MANAGER_AVATAR,
    clubProfile: { name: 'FC 드림', shortName: 'DRM', primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' },
  });

beforeEach(() => {
  store.clear();
  db.writes = [];
  const box = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal('window', {
    localStorage: box,
    sessionStorage: box,
    location: { href: 'https://example.com/?room=ABC234', search: '?room=ABC234' },
    history: { replaceState: vi.fn() },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('v15.8 rooms of the removed multi league', () => {
  for (const status of ['lobby', 'league_draft', 'league_live']) {
    it(`a saved code or link of an old room (${status}) says so, is forgotten and changes nothing in it`, async () => {
      db.room = { id: 'r1', code: 'ABC234', mode: 'multi_league', status, host_player_id: 'friend', settings: {}, match_state: null };
      db.players = [{ id: 'p1', room_id: 'r1', player_id: 'me', seat: 1, nickname: '감독' }];
      saveActiveRoomCode('ABC234');
      const res = await join('ABC234');
      expect(res.data).toBeNull();
      expect(res.error).toBe('멀티 리그 방은 이제 열 수 없습니다.');
      expect(loadActiveRoomCode()).toBeNull();
      expect(db.writes).toEqual([]);
    });
  }

  it('the code of a 1v1 still going on is kept when an old league code is typed', async () => {
    db.room = { id: 'r1', code: 'ABC234', mode: 'multi_league', status: 'lobby', host_player_id: 'friend', settings: {}, match_state: null };
    db.players = [];
    saveActiveRoomCode('XYZ789');
    expect((await join('ABC234')).error).toBe('멀티 리그 방은 이제 열 수 없습니다.');
    expect(loadActiveRoomCode()).toBe('XYZ789');
  });
});

describe('v15.4 the countdown at a 1v1 break', () => {
  it('counts down from the limit, never below zero, and says nothing without a start', () => {
    expect(MP_BREAK_WAIT_MAX_MS).toBe(180_000);
    expect(getMpBreakWaitRemainingMs(1000, 1000)).toBe(180_000);
    expect(getMpBreakWaitRemainingMs(1000, 61_000)).toBe(120_000);
    expect(getMpBreakWaitRemainingMs(1000, 999_999)).toBe(0);
    expect(getMpBreakWaitRemainingMs(5000, 1000)).toBe(180_000); // a friend's clock behind the host's
    expect(getMpBreakWaitRemainingMs(null, 1000)).toBeNull();
    expect(getMpBreakWaitRemainingMs(undefined, 1000)).toBeNull();
  });
});

describe('v15.8 nothing in the game offers the multi league any more', () => {
  const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!./**'], { query: '?raw', import: 'default', eager: true });
  it('only the release notes and the answer to an old room name it', () => {
    const named = Object.entries(sources)
      .filter(([, src]) => /멀티 ?리그|1v1 · 리그|multi_league|[mM]pLeague/.test(src.replace(/clampLeague/g, '')))
      .map(([file]) => file.replace('../', ''));
    expect(named.filter((f) => !/WhatsNewModal|patchNotes/.test(f))).toEqual(['services/multiplayerService.ts']);
  });
});
