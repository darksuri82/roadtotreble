import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

const MOVE_CANCEL_PX = 8;

/**
 * Press and hold (touch or mouse) for a secondary action such as opening a player card, where a tap
 * already selects. `consumeClick()` tells the click that follows a fired hold to do nothing.
 */
export function useLongPress<T>(onLongPress: (item: T) => void, holdMs = 480) {
  const timerRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const onLongPressRef = useRef(onLongPress);
  useEffect(() => {
    onLongPressRef.current = onLongPress;
  }, [onLongPress]);

  const clear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  };
  useEffect(() => clear, []);

  const bind = (item: T) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      clear();
      firedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        firedRef.current = true;
        onLongPressRef.current(item);
      }, holdMs);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const start = startRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_CANCEL_PX) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
  });

  const consumeClick = (): boolean => {
    if (!firedRef.current) return false;
    firedRef.current = false;
    return true;
  };

  return { bind, consumeClick };
}
