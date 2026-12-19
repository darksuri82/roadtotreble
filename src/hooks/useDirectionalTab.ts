import { useCallback, useState } from 'react';

/** v12.83 which way a tab's panel slides in: from the side of the tab that was picked */
export type TabSlideDir = 'right' | 'left' | 'fade';

export const TAB_SLIDE_CLASS: Readonly<Record<TabSlideDir, string>> = {
  right: 'tab-in-right',
  left: 'tab-in-left',
  fade: 'tab-in-fade',
};

/**
 * v12.83 a tab state that remembers the direction of the last change, so the panel (keyed on the tab)
 * can slide in from the side the user moved toward. The direction is worked out in the click itself
 * (no effect, no ref read in render).
 */
export function useDirectionalTab<T extends string>(order: readonly T[], initial: T) {
  const [state, setState] = useState<{ tab: T; dir: TabSlideDir }>({ tab: initial, dir: 'fade' });
  const select = useCallback(
    (next: T) => {
      setState((prev) => {
        if (prev.tab === next) return prev;
        const from = order.indexOf(prev.tab);
        const to = order.indexOf(next);
        const dir: TabSlideDir = from < 0 || to < 0 ? 'fade' : to > from ? 'right' : 'left';
        return { tab: next, dir };
      });
    },
    [order],
  );
  return { tab: state.tab, dir: state.dir, slideClass: TAB_SLIDE_CLASS[state.dir], select };
}
