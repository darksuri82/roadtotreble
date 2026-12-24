import { isTourneyThemeId } from '../data/tournamentThemes';
import type { TourneyThemeId } from '../types/mixedTournament';

/** v14.0 `?cup=<theme>-<seed>`: the whole draw of a 16-team tournament fits in one short code. */
export interface CupCode {
  themeId: TourneyThemeId;
  seed: string;
}

const CUP_PARAM = 'cup';
const CODE = /^([a-z0-9_]{1,24})-([0-9a-z]{1,16})$/;
const SEED = /^[0-9a-z]{1,16}$/;

export function formatCupCode(code: CupCode): string {
  return `${code.themeId}-${code.seed}`;
}

/** `null` for anything that is not a known theme and a plain seed. */
export function parseCupCode(raw: string | null | undefined): CupCode | null {
  const match = CODE.exec((raw ?? '').trim().toLowerCase());
  if (!match || !isTourneyThemeId(match[1])) return null;
  return { themeId: match[1], seed: match[2] };
}

function codeFromUrlText(text: string): string | null {
  try {
    return new URL(text).searchParams.get(CUP_PARAM);
  } catch {
    return null;
  }
}

/** What the player may paste: a full link, a full code, or just the seed for the theme on screen. */
export function parseCupInput(raw: string, currentTheme: TourneyThemeId): CupCode | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return parseCupCode(codeFromUrlText(text));
  const query = /[?&]cup=([^&#\s]+)/i.exec(text);
  if (query) return parseCupCode(query[1]);
  const full = parseCupCode(text);
  if (full) return full;
  const seed = text.toLowerCase();
  return SEED.test(seed) ? { themeId: currentTheme, seed } : null;
}

export function buildCupLink(code: CupCode, href: string): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set(CUP_PARAM, formatCupCode(code));
  return url.toString();
}

/** A room invite in the same address always wins. */
export function readCupCodeFromSearch(search: string): CupCode | null {
  try {
    const params = new URLSearchParams(search);
    return params.has('room') ? null : parseCupCode(params.get(CUP_PARAM));
  } catch {
    return null;
  }
}

/** Takes the code out of the address bar and leaves the history entry's own state alone. */
export function clearCupCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(CUP_PARAM)) return;
    url.searchParams.delete(CUP_PARAM);
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    // the address stays as it is
  }
}
