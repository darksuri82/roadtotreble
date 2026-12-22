import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';
import type { ManagerAvatarConfig, UserClubProfile } from '../types/game';
import type { LeagueId } from '../types/league';
import type {
  LocalBlindDraftCache,
  MpLineupPayload,
  MpMatchState,
  MpRoomMode,
  MpRoomPlayerRow,
  MpRoomRow,
  MpRoomSettings,
  MpRoomSnapshot,
  MpRoomStatus,
  MpTacticSubmission,
} from '../types/multiplayer';
import { describeServiceError } from './serviceErrorText';

export const MP_HOST_TEAM_ID = 'mp-host';
export const MP_GUEST_TEAM_ID = 'mp-guest';

const PLAYER_ID_KEY = 'rtt_mp_player_id_v1';
const LAST_ROOM_CODE_KEY = 'rtt_mp_last_room_code_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_MP_LEAGUE_POOL: LeagueId[] = [
  'epl',
  'laliga',
  'seriea',
  'bundesliga',
  'ligue1',
];

export interface MpServiceResult<T> {
  data: T | null;
  error: string | null;
}

export function getOrCreateMpPlayerId(): string {
  if (typeof window === 'undefined') {
    return `mp-server-${Math.random().toString(36).slice(2, 10)}`;
  }
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(PLAYER_ID_KEY, generated);
    return generated;
  } catch {
    return `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function saveActiveRoomCode(code: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!code) {
      window.localStorage.removeItem(LAST_ROOM_CODE_KEY);
    } else {
      window.localStorage.setItem(LAST_ROOM_CODE_KEY, sanitizeRoomCode(code));
    }
  } catch {
    // ignore storage quota failures
  }
}

export function loadActiveRoomCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(LAST_ROOM_CODE_KEY);
    return saved && saved.length === 6 ? saved : null;
  } catch {
    return null;
  }
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function buildInviteUrl(roomCode: string): string {
  const clean = sanitizeRoomCode(roomCode);
  if (typeof window === 'undefined') return `?room=${clean}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', clean);
  return url.toString();
}

export function extractRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return null;
    const clean = sanitizeRoomCode(raw);
    return clean.length === 6 ? clean : null;
  } catch {
    return null;
  }
}

export function clearRoomCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // ignore
  }
}

/**
 * Pure privacy-preserving payload builder for in-progress blind draft updates.
 * Guarantees NO player picks or manager trait are ever serialized before draft completion.
 */
export function buildDraftProgressPayload(
  progress: number,
  completed = false,
): { draft_progress: number; draft_completed: boolean } {
  const clamped = Math.max(0, Math.min(16, Math.round(progress)));
  return {
    draft_progress: clamped,
    draft_completed: completed,
  };
}

function localDraftStorageKey(roomCode: string, playerId: string): string {
  return `rtt_mp_draft_${sanitizeRoomCode(roomCode)}_${playerId}`;
}

export function saveLocalMpDraft(cache: LocalBlindDraftCache): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      localDraftStorageKey(cache.roomCode, cache.playerId),
      JSON.stringify(cache),
    );
  } catch {
    // ignore
  }
}

export function loadLocalMpDraft(
  roomCode: string,
  playerId: string,
  expectedGeneration: number,
): LocalBlindDraftCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      localDraftStorageKey(roomCode, playerId),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalBlindDraftCache;
    if (parsed.draftGeneration !== expectedGeneration) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalMpDraft(roomCode: string, playerId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(localDraftStorageKey(roomCode, playerId));
  } catch {
    // ignore
  }
}

const MP_SERVER_OFF = '멀티플레이 서버에 연결할 수 없습니다.';
const MP_NOT_READY = '지금은 멀티플레이를 할 수 없습니다. 잠시 뒤 다시 시도해 주세요.';
const MP_LEAGUE_NOT_READY = '지금은 멀티 리그를 열 수 없습니다. 잠시 뒤 다시 시도해 주세요.';
const MP_JOIN_FAILED = '방에 들어가지 못했습니다. 초대 코드를 확인하고 다시 시도해 주세요.';
const MP_CREATE_FAILED = '방을 만들지 못했습니다. 다시 눌러 주세요.';

function normalizeError(err: unknown, fallback: string): string {
  return describeServiceError(err, fallback, {
    notReady: MP_NOT_READY,
    gone: '방이 없어졌습니다. 초대 코드를 확인해 주세요.',
  });
}

export async function fetchRoomSnapshot(
  roomId: string,
): Promise<MpServiceResult<MpRoomSnapshot>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured) {
    return { data: null, error: MP_SERVER_OFF };
  }
  try {
    const [roomRes, playersRes] = await Promise.all([
      client.from('mp_rooms').select('*').eq('id', roomId).single(),
      client
        .from('mp_room_players')
        .select('*')
        .eq('room_id', roomId)
        .order('seat', { ascending: true }),
    ]);

    if (roomRes.error || !roomRes.data) {
      return {
        data: null,
        error: normalizeError(roomRes.error, '방을 찾을 수 없습니다.'),
      };
    }
    if (playersRes.error) {
      return {
        data: null,
        error: normalizeError(playersRes.error, '참가자 명단을 받지 못했습니다. 다시 시도해 주세요.'),
      };
    }
    return {
      data: {
        room: roomRes.data as MpRoomRow,
        players: (playersRes.data ?? []) as MpRoomPlayerRow[],
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: normalizeError(err, MP_JOIN_FAILED) };
  }
}

export async function fetchRoomSnapshotByCode(
  code: string,
): Promise<MpServiceResult<MpRoomSnapshot>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured) {
    return { data: null, error: MP_SERVER_OFF };
  }
  const clean = sanitizeRoomCode(code);
  if (clean.length !== 6) {
    return { data: null, error: '6자리 초대 코드를 입력해 주세요.' };
  }
  try {
    const { data: roomData, error: roomErr } = await client
      .from('mp_rooms')
      .select('*')
      .eq('code', clean)
      .maybeSingle();

    if (roomErr) {
      return { data: null, error: normalizeError(roomErr, MP_JOIN_FAILED) };
    }
    if (!roomData) {
      return { data: null, error: '이 코드로 만든 방이 없습니다. 초대 코드를 확인해 주세요.' };
    }
    const { data: playersData, error: playersErr } = await client
      .from('mp_room_players')
      .select('*')
      .eq('room_id', roomData.id)
      .order('seat', { ascending: true });

    if (playersErr) {
      return {
        data: null,
        error: normalizeError(playersErr, MP_JOIN_FAILED),
      };
    }
    return {
      data: {
        room: roomData as MpRoomRow,
        players: (playersData ?? []) as MpRoomPlayerRow[],
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: normalizeError(err, MP_JOIN_FAILED) };
  }
}

export async function createRoom(params: {
  playerId: string;
  nickname: string;
  avatar: ManagerAvatarConfig;
  clubProfile: UserClubProfile;
  mode?: MpRoomMode;
  settings?: Partial<MpRoomSettings>;
}): Promise<MpServiceResult<MpRoomSnapshot>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured) {
    return { data: null, error: MP_SERVER_OFF };
  }

  const settings: MpRoomSettings = {
    draftLeaguePool: params.settings?.draftLeaguePool?.length
      ? params.settings.draftLeaguePool
      : [...DEFAULT_MP_LEAGUE_POOL],
    knockoutRules: params.settings?.knockoutRules ?? true,
    draftGeneration: 1,
    matchNumber: 1,
    ...(params.mode === 'multi_league' && params.settings?.league
      ? { league: params.settings.league }
      : {}),
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode();
    try {
      const insertRoomPayload: Record<string, unknown> = {
        code,
        status: 'lobby',
        host_player_id: params.playerId,
        settings,
        match_state: null,
      };
      // Only pass explicit mode for non-default modes; for 1v1, let DB column DEFAULT satisfy any mode CHECK constraint.
      if (params.mode === 'multi_league') {
        insertRoomPayload.mode = 'multi_league';
      }

      const { data: roomData, error: roomErr } = await client
        .from('mp_rooms')
        .insert(insertRoomPayload)
        .select('*')
        .single();

      if (roomErr) {
        if (roomErr.code === '23505') continue; // duplicate code collision
        if (roomErr.code === '23514' && params.mode === 'multi_league') {
          console.warn('[RoadToTreble] run the v8.0 section of supabase/schema.sql to open multi leagues', roomErr);
          return {
            data: null,
            error: MP_LEAGUE_NOT_READY,
          };
        }
        return { data: null, error: normalizeError(roomErr, MP_CREATE_FAILED) };
      }

      const basePlayerPayload = {
        room_id: roomData.id,
        player_id: params.playerId,
        nickname: params.nickname.trim() || '감독',
        avatar_json: params.avatar,
        club_profile: params.clubProfile,
        is_ready: false,
        draft_progress: 0,
        draft_completed: false,
        lineup_payload: null,
        tactic_submission: null,
      };

      let playerRes = await client
        .from('mp_room_players')
        .insert({ ...basePlayerPayload, seat: 0 })
        .select('*')
        .single();

      if (playerRes.error?.code === '23514') {
        playerRes = await client
          .from('mp_room_players')
          .insert({ ...basePlayerPayload, seat: 1 })
          .select('*')
          .single();
      }

      if (playerRes.error || !playerRes.data) {
        return {
          data: null,
          error: normalizeError(playerRes.error, MP_CREATE_FAILED),
        };
      }

      saveActiveRoomCode(code);
      return {
        data: {
          room: roomData as MpRoomRow,
          players: [playerRes.data as MpRoomPlayerRow],
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: normalizeError(err, MP_CREATE_FAILED) };
    }
  }

  return { data: null, error: '초대 코드를 만들지 못했습니다. 다시 눌러 주세요.' };
}

export async function joinRoomByCode(params: {
  code: string;
  playerId: string;
  nickname: string;
  avatar: ManagerAvatarConfig;
  clubProfile: UserClubProfile;
}): Promise<MpServiceResult<MpRoomSnapshot>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured) {
    return { data: null, error: MP_SERVER_OFF };
  }

  const snapRes = await fetchRoomSnapshotByCode(params.code);
  if (snapRes.error || !snapRes.data) return snapRes;

  const { room, players } = snapRes.data;
  const existingMe = players.find((p) => p.player_id === params.playerId);

  if (existingMe) {
    // Rejoin existing seat seamlessly (works across refresh in lobby / draft / tactics / live_match!)
    if (room.status === 'lobby') {
      await client
        .from('mp_room_players')
        .update({
          nickname: params.nickname.trim() || existingMe.nickname,
          avatar_json: params.avatar,
          club_profile: params.clubProfile,
        })
        .eq('id', existingMe.id);
    }
    saveActiveRoomCode(room.code);
    return fetchRoomSnapshot(room.id);
  }

  if (room.status !== 'lobby') {
    return { data: null, error: '이미 경기를 시작한 방입니다.' };
  }

  const maxPlayers =
    room.mode === 'multi_league'
      ? Math.max(2, Math.min(4, room.settings?.league?.maxPlayers ?? 4))
      : 2;
  if (players.length >= maxPlayers) {
    return { data: null, error: '방이 가득 찼습니다.' };
  }

  const usedSeats = new Set(players.map((p) => p.seat));
  const minSeat = players.some((p) => p.seat === 0) ? 0 : 1;
  let nextSeat = minSeat + 1;
  while (usedSeats.has(nextSeat)) nextSeat += 1;

  try {
    const baseJoinPayload = {
      room_id: room.id,
      player_id: params.playerId,
      nickname: params.nickname.trim() || '도전자',
      avatar_json: params.avatar,
      club_profile: params.clubProfile,
      is_ready: false,
      draft_progress: 0,
      draft_completed: false,
      lineup_payload: null,
      tactic_submission: null,
    };

    let { error: insertErr } = await client
      .from('mp_room_players')
      .insert({ ...baseJoinPayload, seat: nextSeat });

    if (insertErr?.code === '23514') {
      const altSeat = nextSeat === 1 ? 2 : 1;
      const retry = await client
        .from('mp_room_players')
        .insert({ ...baseJoinPayload, seat: altSeat });
      insertErr = retry.error;
    }

    if (insertErr) {
      return { data: null, error: normalizeError(insertErr, MP_JOIN_FAILED) };
    }

    saveActiveRoomCode(room.code);
    return fetchRoomSnapshot(room.id);
  } catch (err) {
    return { data: null, error: normalizeError(err, MP_JOIN_FAILED) };
  }
}

export interface OptimisticSettingsSyncController {
  /** Applies next settings optimistically right away and coalesces DB writes in sequence. */
  enqueue: (nextSettings: MpRoomSettings, baseConfirmedSettings: MpRoomSettings) => void;
  /** Returns pending local settings while a write is queued/in-flight so stale snapshots never roll UI back. */
  getPendingSettings: () => MpRoomSettings | null;
  /** Cancels any pending debounce timer and clears pending state (e.g. room leave or start draft). */
  reset: () => void;
  /** Flushes any debounced write immediately (used right before starting draft). */
  flushNow: () => Promise<void>;
}

/**
 * Pure, testable optimistic settings sync controller:
 * - Immediate 0ms optimistic UI update on every click
 * - Coalesces rapid multi-clicks (e.g. toggling 3~5 draft league checkboxes) with a short debounce
 * - Strictly serializes DB writes (max 1 in flight) so an older response can never overwrite a newer click
 * - Preserves local pending settings against stale Realtime/poll echoes until the latest sequence confirms
 * - Rolls back cleanly to the last DB-confirmed settings only if the latest write fails
 */
export function createOptimisticSettingsSync(params: {
  persist: (settings: MpRoomSettings) => Promise<MpServiceResult<boolean>>;
  onOptimisticApply: (settings: MpRoomSettings) => void;
  onRollback: (confirmedSettings: MpRoomSettings, errorMessage: string) => void;
  debounceMs?: number;
}): OptimisticSettingsSyncController {
  const { persist, onOptimisticApply, onRollback, debounceMs = 110 } = params;
  let seq = 0;
  let inFlight = false;
  let pendingSettings: MpRoomSettings | null = null;
  let lastConfirmedSettings: MpRoomSettings | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let activeFlushPromise: Promise<void> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runFlush = async (): Promise<void> => {
    if (inFlight) return;
    inFlight = true;
    try {
      while (pendingSettings !== null) {
        const targetSettings = pendingSettings;
        const targetSeq = seq;
        const res = await persist(targetSettings);
        if (seq !== targetSeq) {
          // A newer click arrived while this request was in flight: ignore stale result & loop to flush latest
          continue;
        }
        if (res.error) {
          const rollbackTarget = lastConfirmedSettings;
          pendingSettings = null;
          if (rollbackTarget) {
            onRollback(rollbackTarget, res.error);
          }
          break;
        }
        // Confirmed latest sequence
        lastConfirmedSettings = targetSettings;
        pendingSettings = null;
        break;
      }
    } finally {
      inFlight = false;
      activeFlushPromise = null;
    }
  };

  const triggerFlush = (): Promise<void> => {
    clearTimer();
    if (!activeFlushPromise) {
      activeFlushPromise = runFlush();
    }
    return activeFlushPromise;
  };

  return {
    enqueue(nextSettings: MpRoomSettings, baseConfirmedSettings: MpRoomSettings) {
      if (pendingSettings === null && !inFlight) {
        lastConfirmedSettings = baseConfirmedSettings;
      }
      seq += 1;
      pendingSettings = nextSettings;
      onOptimisticApply(nextSettings);

      if (inFlight) {
        // Active loop will automatically pick up the new `pendingSettings` when current write returns
        return;
      }
      clearTimer();
      if (debounceMs <= 0) {
        void triggerFlush();
      } else {
        timer = setTimeout(() => {
          timer = null;
          void triggerFlush();
        }, debounceMs);
      }
    },
    getPendingSettings() {
      return pendingSettings;
    },
    reset() {
      clearTimer();
      seq += 1;
      pendingSettings = null;
      lastConfirmedSettings = null;
    },
    async flushNow() {
      clearTimer();
      if (pendingSettings !== null || activeFlushPromise) {
        await triggerFlush();
      }
    },
  };
}

export async function updateRoomSettings(
  roomId: string,
  settings: MpRoomSettings,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };
  const { error } = await client
    .from('mp_rooms')
    .update({ settings })
    .eq('id', roomId);
  if (error) return { data: null, error: normalizeError(error, '방 설정을 저장하지 못해 이전 설정으로 되돌렸습니다.') };
  return { data: true, error: null };
}

export async function updatePlayerReady(
  roomId: string,
  playerId: string,
  isReady: boolean,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };
  const { error } = await client
    .from('mp_room_players')
    .update({ is_ready: isReady })
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) return { data: null, error: normalizeError(error, '준비 상태가 전달되지 않았습니다. 다시 눌러 주세요.') };
  return { data: true, error: null };
}

/**
 * Atomically updates both `is_ready` and `tactic_submission` in a single Postgres row UPDATE.
 * Guarantees Host never observes `is_ready = true` before seeing the player's latest reveal touchline orders.
 */
export async function updatePlayerReadyWithSubmission(
  roomId: string,
  playerId: string,
  isReady: boolean,
  submission?: MpTacticSubmission | null,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };
  const patch: Record<string, unknown> = { is_ready: isReady };
  if (submission !== undefined) {
    patch.tactic_submission = submission;
  }
  const { error } = await client
    .from('mp_room_players')
    .update(patch)
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) return { data: null, error: normalizeError(error, '준비 상태가 전달되지 않았습니다. 다시 눌러 주세요.') };
  return { data: true, error: null };
}

export async function updatePlayerProfile(params: {
  roomId: string;
  playerId: string;
  nickname: string;
  avatar: ManagerAvatarConfig;
  clubProfile: UserClubProfile;
}): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };
  const { error } = await client
    .from('mp_room_players')
    .update({
      nickname: params.nickname.trim() || '감독',
      avatar_json: params.avatar,
      club_profile: params.clubProfile,
    })
    .eq('room_id', params.roomId)
    .eq('player_id', params.playerId);
  if (error) {
    return {
      data: null,
      error: normalizeError(error, '감독 · 구단 정보를 저장하지 못했습니다. 다시 눌러 주세요.'),
    };
  }
  return { data: true, error: null };
}

export async function startBlindDraft(
  roomId: string,
  currentSettings: MpRoomSettings,
  /** v12.77 a new-draft rematch keeps the head-to-head record (the same way a same-team rematch does) */
  prevSeriesWins?: { host: number; guest: number; draws: number },
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const nextSettings: MpRoomSettings = {
    ...currentSettings,
    draftGeneration: (currentSettings.draftGeneration ?? 1) + 1,
  };

  const resetPlayers = await client
    .from('mp_room_players')
    .update({
      is_ready: false,
      draft_progress: 0,
      draft_completed: false,
      lineup_payload: null,
      tactic_submission: null,
    })
    .eq('room_id', roomId);

  if (resetPlayers.error) {
    return { data: null, error: normalizeError(resetPlayers.error, '드래프트를 시작하지 못했습니다. 다시 눌러 주세요.') };
  }

  const updateRoom = await client
    .from('mp_rooms')
    .update({
      status: 'drafting',
      settings: nextSettings,
      match_state: prevSeriesWins
        ? ({ seriesWins: prevSeriesWins } as unknown as MpMatchState)
        : null,
    })
    .eq('id', roomId);

  if (updateRoom.error) {
    return { data: null, error: normalizeError(updateRoom.error, '드래프트를 시작하지 못했습니다. 다시 눌러 주세요.') };
  }
  return { data: true, error: null };
}

export async function updateDraftProgress(
  roomId: string,
  playerId: string,
  progress: number,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const safePayload = buildDraftProgressPayload(progress, false);
  const { error } = await client
    .from('mp_room_players')
    .update(safePayload)
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) return { data: null, error: normalizeError(error, '드래프트 진행 상황을 보내지 못했습니다.') };
  return { data: true, error: null };
}

export async function submitBlindDraftLineup(
  roomId: string,
  playerId: string,
  lineup: MpLineupPayload,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const { error } = await client
    .from('mp_room_players')
    .update({
      draft_progress: 16,
      draft_completed: true,
      lineup_payload: lineup,
      tactic_submission: null,
    })
    .eq('room_id', roomId)
    .eq('player_id', playerId);

  if (error) return { data: null, error: normalizeError(error, '스쿼드를 보내지 못했습니다. 다시 제출해 주세요.') };
  return { data: true, error: null };
}

function getStatusCandidates(status: MpRoomStatus): MpRoomStatus[] {
  if (
    status === 'live_match' ||
    status === 'live' ||
    status === 'playing' ||
    status === 'match' ||
    status === 'in_match' ||
    status === 'in_progress' ||
    status === 'first_half' ||
    status === 'simulating'
  ) {
    return [
      'live_match',
      'live',
      'playing',
      'match',
      'in_match',
      'in_progress',
      'first_half',
      'simulating',
    ];
  }
  if (status === 'tactics' || status === 'pre_match') {
    return ['tactics', 'pre_match'];
  }
  if (status === 'finished' || status === 'completed' || status === 'ended') {
    return ['finished', 'completed', 'ended'];
  }
  return [status];
}

export async function updateRoomStatus(
  roomId: string,
  status: MpRoomStatus,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const candidates = getStatusCandidates(status);
  let lastErr: unknown = null;
  for (const candidate of candidates) {
    const { error } = await client
      .from('mp_rooms')
      .update({ status: candidate })
      .eq('id', roomId);
    if (!error) return { data: true, error: null };
    lastErr = error;
    if (error.code !== '23514') break;
  }
  return { data: null, error: normalizeError(lastErr, '다음 단계로 넘어가지 못했습니다. 연결을 확인해 주세요.') };
}

export async function submitTacticBarrier(
  roomId: string,
  playerId: string,
  submission: MpTacticSubmission,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const { error } = await client
    .from('mp_room_players')
    .update({ tactic_submission: submission })
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) return { data: null, error: normalizeError(error, '전술이 전달되지 않았습니다. 다시 눌러 주세요.') };
  return { data: true, error: null };
}

export async function clearMyTacticBarrier(
  roomId: string,
  playerId: string,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const { error } = await client
    .from('mp_room_players')
    .update({ tactic_submission: null })
    .eq('room_id', roomId)
    .eq('player_id', playerId);
  if (error) return { data: null, error: normalizeError(error, '전술 확정을 풀지 못했습니다. 다시 눌러 주세요.') };
  return { data: true, error: null };
}

export async function publishMatchState(
  roomId: string,
  status: MpRoomStatus,
  matchState: MpMatchState,
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const candidates = getStatusCandidates(status);
  let lastErr: unknown = null;
  let hitCheckConstraint = false;

  for (const candidate of candidates) {
    const { error } = await client
      .from('mp_rooms')
      .update({
        status: candidate,
        match_state: matchState,
      })
      .eq('id', roomId);
    if (!error) return { data: true, error: null };
    lastErr = error;
    if (error.code === '23514') {
      hitCheckConstraint = true;
      continue;
    }
    break;
  }

  // Ultimate resilience: if DB has a custom status CHECK constraint, still persist match_state so both clients launch & sync!
  if (hitCheckConstraint) {
    const { error: stateOnlyErr } = await client
      .from('mp_rooms')
      .update({ match_state: matchState })
      .eq('id', roomId);
    if (!stateOnlyErr) return { data: true, error: null };
    lastErr = stateOnlyErr;
  }

  return { data: null, error: normalizeError(lastErr, '경기 정보를 보내지 못했습니다. 연결을 확인해 주세요.') };
}

export async function resetRoomForSameTeamRematch(
  roomId: string,
  currentSettings: MpRoomSettings,
  prevSeriesWins?: { host: number; guest: number; draws: number },
): Promise<MpServiceResult<boolean>> {
  const client = getSupabaseClient();
  if (!client) return { data: null, error: MP_SERVER_OFF };

  const nextSettings: MpRoomSettings = {
    ...currentSettings,
    matchNumber: (currentSettings.matchNumber ?? 1) + 1,
  };

  await client
    .from('mp_room_players')
    .update({ tactic_submission: null, is_ready: false })
    .eq('room_id', roomId);

  const candidates = getStatusCandidates('tactics');
  let lastErr: unknown = null;
  for (const candidate of candidates) {
    const { error } = await client
      .from('mp_rooms')
      .update({
        status: candidate,
        settings: nextSettings,
        match_state: prevSeriesWins
          ? ({
              seriesWins: prevSeriesWins,
            } as unknown as MpMatchState)
          : null,
      })
      .eq('id', roomId);
    if (!error) return { data: true, error: null };
    lastErr = error;
    if (error.code !== '23514') break;
  }

  return { data: null, error: normalizeError(lastErr, '재대결을 시작하지 못했습니다. 다시 눌러 주세요.') };
}

export async function leaveRoom(
  roomId: string,
  playerId: string,
): Promise<void> {
  saveActiveRoomCode(null);
  clearRoomCodeFromUrl();
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client
      .from('mp_room_players')
      .delete()
      .eq('room_id', roomId)
      .eq('player_id', playerId);
  } catch {
    // ignore cleanup error
  }
}

export function subscribeToRoom(params: {
  roomId: string;
  playerId: string;
  nickname: string;
  onSnapshot: (snapshot: MpRoomSnapshot) => void;
  onRoomRowPatch?: (nextRoom: MpRoomRow) => void;
  onPresenceChange: (onlinePlayerIds: string[]) => void;
  onConnectionStatus?: (status: 'connecting' | 'connected' | 'reconnecting') => void;
}): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const {
    roomId,
    playerId,
    nickname,
    onSnapshot,
    onRoomRowPatch,
    onPresenceChange,
    onConnectionStatus,
  } = params;

  let disposed = false;
  let refreshTimer: number | null = null;
  let refreshInFlight = false;
  let refreshQueued = false;

  const runRefresh = async () => {
    if (disposed) return;
    if (refreshInFlight) {
      refreshQueued = true;
      return;
    }
    refreshInFlight = true;
    try {
      do {
        refreshQueued = false;
        const res = await fetchRoomSnapshot(roomId);
        if (!disposed && res.data) {
          onSnapshot(res.data);
        }
      } while (!disposed && refreshQueued);
    } finally {
      refreshInFlight = false;
    }
  };

  const scheduleRefresh = () => {
    if (disposed) return;
    if (refreshTimer !== null) window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null;
      void runRefresh();
    }, 60);
  };

  onConnectionStatus?.('connecting');

  const channel: RealtimeChannel = client
    .channel(`mp-room:${roomId}`, {
      config: {
        presence: { key: playerId },
      },
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'mp_rooms',
        filter: `id=eq.${roomId}`,
      },
      (payload) => {
        const nextRow = payload.new as Partial<MpRoomRow> | null;
        if (
          onRoomRowPatch &&
          nextRow &&
          typeof nextRow.id === 'string' &&
          nextRow.id === roomId &&
          typeof nextRow.status === 'string' &&
          nextRow.settings &&
          typeof nextRow.settings === 'object'
        ) {
          onRoomRowPatch(nextRow as MpRoomRow);
          // For lobby settings-only changes, avoid triggering redundant 2-table full room re-fetches
          if (nextRow.status === 'lobby') {
            return;
          }
        }
        scheduleRefresh();
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'mp_room_players',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        scheduleRefresh();
      },
    )
    .on('presence', { event: 'sync' }, () => {
      if (disposed) return;
      const state = channel.presenceState();
      const onlineIds = Object.keys(state);
      onPresenceChange(onlineIds);
    })
    .subscribe(async (status) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        onConnectionStatus?.('connected');
        await channel.track({
          playerId,
          nickname,
          onlineAt: new Date().toISOString(),
        });
        scheduleRefresh();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onConnectionStatus?.('reconnecting');
      }
    });

  const handleVisibility = () => {
    if (!disposed && document.visibilityState === 'visible') {
      scheduleRefresh();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);

  // Periodic safety poll (every 6s; realtime postgres_changes & Broadcast handle instant sync)
  const pollInterval = window.setInterval(() => {
    if (!disposed && document.visibilityState === 'visible') {
      scheduleRefresh();
    }
  }, 6000);

  return () => {
    disposed = true;
    if (refreshTimer !== null) window.clearTimeout(refreshTimer);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.clearInterval(pollInterval);
    void client.removeChannel(channel);
  };
}
