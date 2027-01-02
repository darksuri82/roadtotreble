import { useCallback, useEffect, useRef } from 'react';

/** The training · academy · stats half of the squad tab. */
export const SQUAD_RIGHT_PANEL_ID = 'squad-right-panel';
/** From this width (px, Tailwind lg) the panel stands beside the formation. */
const SIDE_BY_SIDE_PX = 1024;

/**
 * On a phone the squad tab is one column: the training ground and the academy are well below the
 * formation. A button that promises one of them has to bring it into view once the tab is open.
 */
export function useRevealSquadPanel(): () => void {
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return useCallback(() => {
    if (window.innerWidth >= SIDE_BY_SIDE_PX) return;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      document.getElementById(SQUAD_RIGHT_PANEL_ID)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  }, []);
}
