import { useSyncExternalStore } from 'react';
import { isUiSfxMuted, subscribeUiSfx } from '../engine/uiSfx';

/** The menu-sound switch (`rtt.uiSfx.muted`), kept in step wherever it is shown. */
export function useUiSfxMuted(): boolean {
  return useSyncExternalStore(subscribeUiSfx, isUiSfxMuted, () => false);
}
