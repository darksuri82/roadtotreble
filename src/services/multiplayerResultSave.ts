import type { MatchResult } from '../types/league';
import type {
  MpMatchState,
  MpRoomSnapshot,
  MpTacticSubmission,
} from '../types/multiplayer';
import {
  fetchRoomSnapshot,
  MP_HOST_TEAM_ID,
  publishMatchState,
  submitTacticBarrier,
} from './multiplayerService';
import type { MpServiceResult } from './multiplayerService';

export interface MpSeriesWins {
  host: number;
  guest: number;
  draws: number;
}

/** The series after one more 1v1. Penalties decide a drawn match. */
export function nextMpSeriesWins(
  series: MpSeriesWins,
  result: Pick<MatchResult, 'homeGoals' | 'awayGoals' | 'extraTime'>,
): MpSeriesWins {
  const pens = result.extraTime?.penalties;
  if (pens) {
    return pens.winnerTeamId === MP_HOST_TEAM_ID
      ? { ...series, host: series.host + 1 }
      : { ...series, guest: series.guest + 1 };
  }
  if (result.homeGoals > result.awayGoals) return { ...series, host: series.host + 1 };
  if (result.homeGoals < result.awayGoals) return { ...series, guest: series.guest + 1 };
  return { ...series, draws: series.draws + 1 };
}

/** "전적 민수 2승 · 1무 · 지훈 0승". Two managers with one nickname read as 내 팀 / 상대. */
export function formatMpSeries(series: MpSeriesWins, hostName: string, guestName: string, isHost: boolean): string {
  const same = hostName.trim() === guestName.trim();
  const host = same ? (isHost ? '내 팀' : '상대') : hostName;
  const guest = same ? (isHost ? '상대' : '내 팀') : guestName;
  const draws = series.draws > 0 ? `${series.draws}무 · ` : '';
  return `전적 ${host} ${series.host}승 · ${draws}${guest} ${series.guest}승`;
}

/** What this screen still owes the server once its match report is open. */
export interface MpReportSave {
  roomId: string;
  matchId: string;
  playerId: string;
  /** "My report is open": the host's rematch waits for the guest's. */
  ack: MpTacticSubmission | null;
  /** Host only: the finished match. Carries the series total, never a "+1". */
  finished: MpMatchState | null;
}

export interface MpReportSaveIo {
  fetchRoom: (roomId: string) => Promise<MpServiceResult<MpRoomSnapshot>>;
  sendAck: (
    roomId: string,
    playerId: string,
    ack: MpTacticSubmission,
  ) => Promise<MpServiceResult<boolean>>;
  publish: (roomId: string, state: MpMatchState) => Promise<MpServiceResult<boolean>>;
}

export const MP_REPORT_SAVE_IO: MpReportSaveIo = {
  fetchRoom: fetchRoomSnapshot,
  sendAck: submitTacticBarrier,
  publish: (roomId, state) => publishMatchState(roomId, 'finished', state),
};

/**
 * One round of sending. Returns what is still owed (`null` once nothing is left).
 *
 * A repeat looks at the room first: an answer lost on the way back may already have been written, and
 * the managers may have moved on to a rematch. Either way nothing is written twice.
 */
export async function sendMpReportSave(
  save: MpReportSave,
  isRetry: boolean,
  io: MpReportSaveIo = MP_REPORT_SAVE_IO,
): Promise<{ left: MpReportSave | null; snapshot: MpRoomSnapshot | null }> {
  let { ack, finished } = save;
  if (isRetry) {
    const room = await io.fetchRoom(save.roomId);
    if (!room.data) return { left: save, snapshot: null };
    const state = room.data.room.match_state;
    if (state?.matchId !== save.matchId) return { left: null, snapshot: room.data };
    if (state.phase === 'finished') finished = null;
    if (!ack && !finished) return { left: null, snapshot: room.data };
  }
  const [ackRes, finishedRes] = await Promise.all([
    ack ? io.sendAck(save.roomId, save.playerId, ack) : null,
    finished ? io.publish(save.roomId, finished) : null,
  ]);
  if (ackRes && !ackRes.error) ack = null;
  if (finishedRes && !finishedRes.error) finished = null;
  if (ack || finished) return { left: { ...save, ack, finished }, snapshot: null };
  const after = await io.fetchRoom(save.roomId);
  return { left: null, snapshot: after.data };
}

/** Wait before the next try: 1.5s, 3s, 6s, then every 8s. */
export function mpReportRetryDelayMs(failures: number): number {
  return Math.min(8_000, 1_500 * 2 ** Math.max(0, failures - 1));
}

const PENDING_RESULT_KEY = 'rtt_mp_unsaved_result_v1';

export interface MpUnsavedResult {
  roomId: string;
  matchId: string;
  seriesWins: MpSeriesWins;
}

/** Kept on the host's device until the server has the result, so a reload does not lose the win. */
export function storeUnsavedMpResult(pending: MpUnsavedResult | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) window.localStorage.setItem(PENDING_RESULT_KEY, JSON.stringify(pending));
    else window.localStorage.removeItem(PENDING_RESULT_KEY);
  } catch {
    // storage full or blocked: the open screen still keeps sending
  }
}

/** The unsaved result of exactly this match, if this device holds one. */
export function loadUnsavedMpResult(
  roomId: string,
  matchId: string | undefined,
): MpUnsavedResult | null {
  if (typeof window === 'undefined' || !matchId) return null;
  try {
    const raw = window.localStorage.getItem(PENDING_RESULT_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<MpUnsavedResult>) : null;
    const s = parsed?.seriesWins;
    if (parsed?.roomId !== roomId || parsed.matchId !== matchId || !s) return null;
    if (![s.host, s.guest, s.draws].every((n) => Number.isInteger(n) && n >= 0)) return null;
    return { roomId, matchId, seriesWins: { host: s.host, guest: s.guest, draws: s.draws } };
  } catch {
    return null;
  }
}
