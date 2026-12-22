/**
 * v12.91 what a failed server call says on screen: one Korean line, never the library's or the database's
 * own English. The original goes to the console for whoever runs the game.
 */

export type ServiceErrorKind =
  /** no connection */
  | 'offline'
  | 'timeout'
  /** row-level security, an expired key */
  | 'denied'
  /** the table, column or function is not on the server (an operator's job, not the player's) */
  | 'not_ready'
  /** the row asked for is not there, or what it belongs to has been removed */
  | 'gone'
  | 'other';

const NOT_READY_CODES = new Set(['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']);
const DENIED_CODES = new Set(['42501', 'PGRST301', 'PGRST302', '401', '403']);
const GONE_CODES = new Set(['PGRST116', '23503']);
const TIMEOUT_CODES = new Set(['57014', 'PGRST003', '504']);

function readError(err: unknown): { code: string; message: string } {
  if (typeof err === 'string') return { code: '', message: err };
  if (!err || typeof err !== 'object') return { code: '', message: '' };
  const { code, message } = err as { code?: unknown; message?: unknown };
  return { code: String(code ?? ''), message: String(message ?? '') };
}

export function classifyServiceError(err: unknown): ServiceErrorKind {
  const { code, message } = readError(err);
  if (NOT_READY_CODES.has(code) || /(relation|column|function) .*does not exist|schema cache/i.test(message)) {
    return 'not_ready';
  }
  if (DENIED_CODES.has(code) || /row-level security|permission denied|not authorized|jwt|invalid api key/i.test(message)) {
    return 'denied';
  }
  if (GONE_CODES.has(code)) return 'gone';
  if (TIMEOUT_CODES.has(code) || /time[d ]?-?out|aborted/i.test(message)) return 'timeout';
  if (
    /failed to fetch|fetch failed|load failed|networkerror|network request failed|network error|err_(internet|network|connection)/i.test(
      message,
    )
  ) {
    return 'offline';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  return 'other';
}

const COMMON_TEXT = {
  offline: '인터넷 연결이 끊겼습니다. 연결을 확인하고 다시 시도해 주세요.',
  timeout: '서버 응답이 늦습니다. 잠시 뒤 다시 시도해 주세요.',
  denied: '접속 권한을 확인하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.',
} as const;

/** Polls repeat the same failure every few seconds: each one is written to the console once. */
const logged = new Set<string>();

function logOnce(err: unknown): void {
  const { code, message } = readError(err);
  const key = `${code}:${message}`;
  if (logged.has(key)) return;
  logged.add(key);
  console.warn('[RoadToTreble] server call failed', err);
}

/**
 * The line to show for `err`. `fallback` says what did not work ("방을 만들지 못했습니다. …") and covers
 * everything that has no better explanation. A message that is already Korean is ours: it passes as it is.
 */
export function describeServiceError(
  err: unknown,
  fallback: string,
  words: { notReady?: string; gone?: string } = {},
): string {
  if (!err) return fallback;
  const { message } = readError(err);
  if (/[가-힣]/.test(message)) return message;
  const kind = classifyServiceError(err);
  if (kind === 'offline' || kind === 'timeout') return COMMON_TEXT[kind];
  logOnce(err);
  if (kind === 'denied') return COMMON_TEXT.denied;
  if (kind === 'not_ready') return words.notReady ?? fallback;
  if (kind === 'gone') return words.gone ?? fallback;
  return fallback;
}
