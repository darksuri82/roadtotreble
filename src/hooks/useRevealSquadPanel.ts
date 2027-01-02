import { useCallback, useEffect, useRef } from 'react';

/** The training · academy · stats half of the squad tab. */
export const SQUAD_RIGHT_PANEL_ID = 'squad-right-panel';
/** The formation and tactic buttons at the top of the squad tab. */
export const SQUAD_SHAPE_ID = 'squad-shape';
/** The formation itself, under the tactic buttons. */
export const SQUAD_PITCH_ID = 'squad-pitch';
/** From this width (px, Tailwind lg) the panel stands beside the formation. */
const SIDE_BY_SIDE_PX = 1024;
/** Side by side, a panel that starts above this share of the screen is in view well enough. */
const IN_VIEW_TOP_SHARE = 0.6;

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
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      const target = document.getElementById(targetId);
      if (!target) return;
      const { top } = target.getBoundingClientRect();
      // side by side it is usually in view already; a low laptop screen may still start it at the bottom edge
      if (window.innerWidth >= SIDE_BY_SIDE_PX && top >= 0 && top <= window.innerHeight * IN_VIEW_TOP_SHARE) return;
      target.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  }, []);
}
