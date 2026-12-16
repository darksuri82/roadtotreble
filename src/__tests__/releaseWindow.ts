import { PATCH_NOTES } from '../data/patchNotes';

/**
 * The release window that older release tests check: the latest version, the five What's New
 * tabs and the highlight range. A new release updates this list (and adds its own test) instead
 * of rewriting every older release test.
 */
export const RELEASE_WINDOW = ['v12.63.0', 'v12.62.0', 'v12.61.0', 'v12.60.0', 'v12.59.0'] as const;
export const RELEASE_LATEST = RELEASE_WINDOW[0];

export function isInReleaseWindow(version: string): boolean {
  return (RELEASE_WINDOW as readonly string[]).includes(version);
}

export function toWhatsNewTabId(version: string): string {
  return `v${version.slice(1).replace(/\./g, '')}`;
}

export const RELEASE_TAB_IDS = RELEASE_WINDOW.map(toWhatsNewTabId);
export const RELEASE_TAB_IDS_QUOTED = RELEASE_TAB_IDS.map((id) => `'${id}'`);
export const RELEASE_RANGE = `${RELEASE_WINDOW[RELEASE_WINDOW.length - 1]} ~ ${RELEASE_LATEST}`;
export const RELEASE_DEFAULT_TAB_STATE = `useState<WhatsNewTabId>('${RELEASE_TAB_IDS[0]}')`;

/**
 * Patch-note indices in older tests were written while v12.60.0 was the newest entry. Notes
 * added since then sit in front of it, so those indices shift by this much.
 */
export const NOTES_SINCE_V1260 = PATCH_NOTES.findIndex((note) => note.version === 'v12.60.0');
