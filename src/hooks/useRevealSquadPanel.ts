import { useCallback, useEffect, useRef } from 'react';

/** The training · academy · stats half of the squad tab. */
export const SQUAD_RIGHT_PANEL_ID = 'squad-right-panel';
/** The formation itself, under the tactic buttons. */
export const SQUAD_PITCH_ID = 'squad-pitch';
/** From this width (px, Tailwind lg) the panel stands beside the formation. */
const SIDE_BY_SIDE_PX = 1024;

/**
 * On a phone the squad tab is one column: the formation stands under the tactic buttons, the training
 * ground and the academy well below it. A button that promises one of them has to bring it into view
 * once the tab is open.
 */
export function useRevealSquadPanel(): (targetId?: string) => void {
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  return useCallback((targetId: string = SQUAD_RIGHT_PANEL_ID) => {
    if (window.innerWidth >= SIDE_BY_SIDE_PX) return;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      document.getElementById(targetId)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  }, []);
}
