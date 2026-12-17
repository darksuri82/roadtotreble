import { useEffect } from 'react';

/**
 * v12.65: while the room is waiting on this manager, the browser tab title carries a marker,
 * so a friend who switched tabs notices it from the tab bar.
 */
export function useTurnAttention(active: boolean, label: string): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const original = document.title;
    document.title = `● ${label} · ${original}`;
    return () => {
      document.title = original;
    };
  }, [active, label]);
}
