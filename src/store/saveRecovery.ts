import { LEGACY_BACKUP_KEY, LEGACY_STORAGE_KEY } from '../engine/legacyEngine';
import { MASTERY_BACKUP_KEY } from '../engine/masteryState';
import {
  STORY_ACTIVE_META_KEY,
  STORY_ACTIVE_SAVE_KEY,
  STORY_CODEX_STORAGE_KEY,
} from '../engine/storyModeEngine';
import type { GameState } from '../types/game';

/** Career (single-player) save slot. */
export const GAME_STORAGE_KEY = 'football_draft_game_state_v5';
/** v12.61: a save that could not be read is copied here before anything can overwrite it. */
export const GAME_SAVE_BACKUP_KEY = 'football_draft_game_state_v5_backup';
/** v12.61: set when a save was backed up after a failed load; the title screen shows one small notice. */
export const SAVE_RECOVERY_NOTICE_KEY = 'rtt_save_recovery_notice_v1';
/** v12.61: session flag the error screen sets so the next boot opens the title without touching the save. */
export const BOOT_TO_TITLE_FLAG_KEY = 'rtt_boot_to_title_v1';
/** v12.77: which slot the last write went to ('story' | 'career' | 'none'), so a refresh mid-story resumes the story. */
export const LAST_ACTIVE_SLOT_KEY = 'rtt_last_active_slot_v1';

export type LastActiveSlot = 'story' | 'career' | 'none';

let lastActiveSlotCache: LastActiveSlot | null = null;
// (another tab playing the other slot changes the marker: this tab writes its own again on its next save)
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key === LAST_ACTIVE_SLOT_KEY || e.key === null) lastActiveSlotCache = null;
  });
}

/** Records the slot just written (one tiny write per change of slot, not per save). */
export function markLastActiveSlot(slot: LastActiveSlot): void {
  if (lastActiveSlotCache === slot) return;
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(LAST_ACTIVE_SLOT_KEY, slot);
    lastActiveSlotCache = slot;
  } catch {
    /* a full quota only loses the resume hint */
  }
}

export function readLastActiveSlot(): LastActiveSlot {
  const storage = safeLocalStorage();
  if (!storage) return 'none';
  try {
    const raw = storage.getItem(LAST_ACTIVE_SLOT_KEY);
    const slot: LastActiveSlot = raw === 'story' || raw === 'career' ? raw : 'none';
    lastActiveSlotCache = slot;
    return slot;
  } catch {
    return 'none';
  }
}

function safeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function safeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Copies a raw save string to the backup slot (once per distinct payload) and raises the title notice.
 * Never throws: a full quota only means the backup is skipped.
 */
export function backupUnreadableSave(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const storage = safeLocalStorage();
  if (!storage) return false;
  try {
    if (storage.getItem(GAME_SAVE_BACKUP_KEY) !== raw) {
      storage.setItem(GAME_SAVE_BACKUP_KEY, raw);
    }
    storage.setItem(SAVE_RECOVERY_NOTICE_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export function hasSaveBackup(): boolean {
  const storage = safeLocalStorage();
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(GAME_SAVE_BACKUP_KEY));
  } catch {
    return false;
  }
}

export function readSaveRecoveryNotice(): boolean {
  const storage = safeLocalStorage();
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(SAVE_RECOVERY_NOTICE_KEY));
  } catch {
    return false;
  }
}

export function clearSaveRecoveryNotice(): void {
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    storage.removeItem(SAVE_RECOVERY_NOTICE_KEY);
  } catch {
    /* ignore */
  }
}

export function requestBootToTitle(): void {
  const storage = safeSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(BOOT_TO_TITLE_FLAG_KEY, '1');
  } catch {
    /* ignore */
  }
}

let bootToTitleCache: boolean | null = null;

/**
 * Reads and clears the boot-to-title flag (one boot only). The answer is cached for this page load,
 * so a second initializer call (React StrictMode) sees the same value.
 */
export function consumeBootToTitleFlag(): boolean {
  if (bootToTitleCache !== null) return bootToTitleCache;
  const storage = safeSessionStorage();
  let hit = false;
  if (storage) {
    try {
      hit = storage.getItem(BOOT_TO_TITLE_FLAG_KEY) === '1';
      if (hit) storage.removeItem(BOOT_TO_TITLE_FLAG_KEY);
    } catch {
      hit = false;
    }
  }
  bootToTitleCache = hit;
  return hit;
}

/** A career saved in the middle of a match, as stored: loading it would play that match out and write it. */
export function readCareerInMatch(): GameState | null {
  try {
    const saved = JSON.parse(safeLocalStorage()?.getItem(GAME_STORAGE_KEY) ?? 'null') as GameState | null;
    return saved?.season?.liveHalftime ? saved : null;
  } catch {
    return null;
  }
}

/** `MIXED_TOURNEY_SAVE_KEY`, written out: its file would bring the tournament into the first download. */
const TOURNEY_SAVE_KEY = 'rtt_mixed_tourney_save_v1';

const EXPORT_KEYS = [
  GAME_STORAGE_KEY,
  STORY_ACTIVE_SAVE_KEY,
  STORY_ACTIVE_META_KEY,
  STORY_CODEX_STORAGE_KEY,
  GAME_SAVE_BACKUP_KEY,
  LEGACY_STORAGE_KEY,
  LEGACY_BACKUP_KEY,
  MASTERY_BACKUP_KEY,
  TOURNEY_SAVE_KEY,
];

/** What a save file can bring back (the copies of unreadable saves are only ever taken out). */
const IMPORT_LABELS: Record<string, string> = {
  [GAME_STORAGE_KEY]: '커리어',
  [STORY_ACTIVE_SAVE_KEY]: '스토리',
  [TOURNEY_SAVE_KEY]: '토너먼트',
  [LEGACY_STORAGE_KEY]: '명예의 전당',
  [STORY_CODEX_STORAGE_KEY]: '스토리 기록',
  [MASTERY_BACKUP_KEY]: '마스터리',
};

/** Every save slot as raw strings, for a file export. Missing slots are left out. */
export function collectSaveExport(): Record<string, string> {
  const storage = safeLocalStorage();
  const out: Record<string, string> = {};
  if (!storage) return out;
  for (const key of EXPORT_KEYS) {
    try {
      const raw = storage.getItem(key);
      if (raw) out[key] = raw;
    } catch {
      /* ignore */
    }
  }
  return out;
}

/** Downloads every save slot as one JSON file. Returns false when there is nothing to export. */
export function downloadSaveExport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const payload = collectSaveExport();
  if (Object.keys(payload).length === 0) return false;
  try {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), saves: payload })],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `road-to-treble-save-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export interface SaveImport {
  /** slot key → raw string, as it was exported */
  saves: Record<string, string>;
  /** '커리어', '명예의 전당', … in the order of the slots */
  labels: string[];
  /** when the file was written (null: the file does not say) */
  exportedAt: string | null;
}

/** Reads a file made by `downloadSaveExport`. Null when it is no such file or holds nothing to bring back. */
export function parseSaveImport(text: string): SaveImport | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  const source = (file as { saves?: unknown } | null)?.saves;
  if (!source || typeof source !== 'object') return null;
  const saves: Record<string, string> = {};
  const labels: string[] = [];
  for (const [key, label] of Object.entries(IMPORT_LABELS)) {
    const raw = (source as Record<string, unknown>)[key];
    if (typeof raw !== 'string' || !isJsonObject(raw)) continue;
    saves[key] = raw;
    labels.push(label);
  }
  if (labels.length === 0) return null;
  const meta = (source as Record<string, unknown>)[STORY_ACTIVE_META_KEY];
  if (saves[STORY_ACTIVE_SAVE_KEY] && typeof meta === 'string' && isJsonObject(meta)) {
    saves[STORY_ACTIVE_META_KEY] = meta;
  }
  const at = (file as { exportedAt?: unknown }).exportedAt;
  return {
    saves,
    labels,
    exportedAt: typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : null,
  };
}

function isJsonObject(raw: string): boolean {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

let saveWriteHeld = false;

/** True from a finished import until the page has reloaded: the state still in memory is the old one. */
export function isSaveWriteHeld(): boolean {
  return saveWriteHeld;
}

/**
 * Puts the slots of a save file in place of the ones on this device (slots the file does not have stay).
 * All or nothing: a full quota puts the old ones back and returns false. The page has to reload after it.
 */
export function applySaveImport({ saves }: Pick<SaveImport, 'saves'>): boolean {
  const storage = safeLocalStorage();
  if (!storage) return false;
  const before = new Map<string, string | null>();
  try {
    for (const key of Object.keys(saves)) before.set(key, storage.getItem(key));
    // the old ones go first, so that two big careers never have to fit side by side
    for (const key of before.keys()) storage.removeItem(key);
    for (const [key, raw] of Object.entries(saves)) storage.setItem(key, raw);
  } catch {
    for (const key of before.keys()) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
    for (const [key, raw] of before) {
      try {
        if (raw !== null) storage.setItem(key, raw);
      } catch {
        /* ignore */
      }
    }
    return false;
  }
  saveWriteHeld = true;
  lastActiveSlotCache = null;
  try {
    storage.setItem(
      LAST_ACTIVE_SLOT_KEY,
      saves[GAME_STORAGE_KEY] ? 'career' : saves[STORY_ACTIVE_SAVE_KEY] ? 'story' : 'none',
    );
  } catch {
    /* only the resume hint */
  }
  requestBootToTitle();
  return true;
}

/** Moves the current career save to the backup slot and clears it, so the next boot starts clean. */
export function backupAndClearCareerSave(): void {
  const storage = safeLocalStorage();
  if (!storage) return;
  try {
    const raw = storage.getItem(GAME_STORAGE_KEY);
    if (raw) storage.setItem(GAME_SAVE_BACKUP_KEY, raw);
  } catch {
    /* quota: keep the original save rather than lose it */
    return;
  }
  try {
    storage.removeItem(GAME_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
