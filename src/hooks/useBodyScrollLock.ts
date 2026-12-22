import { useEffect, useSyncExternalStore } from 'react';

let activeLockCount = 0;
// Windows on screen now. Kept apart from the lock count: the reset on a phase change clears that one while a
// window that opened with the new screen is still up.
let openWindowCount = 0;
const windowListeners = new Set<() => void>();
const countWindow = (delta: 1 | -1) => {
  openWindowCount += delta;
  windowListeners.forEach((notify) => notify());
};
let savedScrollY = 0;
let prevStyles: {
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyOverflow: string;
  bodyPaddingRight: string;
  bodyOverscroll: string;
  htmlOverscroll: string;
} | null = null;

function acquireBodyScrollLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeLockCount += 1;
  if (activeLockCount > 1) return;

  const { body, documentElement } = document;
  savedScrollY = window.scrollY || window.pageYOffset || 0;
  const scrollbarWidth = Math.max(0, window.innerWidth - documentElement.clientWidth);

  const wasAlreadyFixed = body.style.position === 'fixed';
  prevStyles = {
    bodyPosition: wasAlreadyFixed ? '' : body.style.position,
    bodyTop: wasAlreadyFixed ? '' : body.style.top,
    bodyLeft: wasAlreadyFixed ? '' : body.style.left,
    bodyRight: wasAlreadyFixed ? '' : body.style.right,
    bodyWidth: wasAlreadyFixed ? '' : body.style.width,
    bodyOverflow:
      wasAlreadyFixed && body.style.overflow === 'hidden'
        ? ''
        : body.style.overflow,
    bodyPaddingRight: wasAlreadyFixed ? '' : body.style.paddingRight,
    bodyOverscroll:
      wasAlreadyFixed && body.style.overscrollBehavior === 'none'
        ? ''
        : body.style.overscrollBehavior,
    htmlOverscroll:
      wasAlreadyFixed && documentElement.style.overscrollBehavior === 'none'
        ? ''
        : documentElement.style.overscrollBehavior,
  };

  documentElement.style.overscrollBehavior = 'none';
  body.style.position = 'fixed';
  body.style.top = `-${savedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'none';
  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${scrollbarWidth}px`;
  }
}

function releaseBodyScrollLock(skipScrollRestore = false): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLockCount <= 0) return;
  activeLockCount -= 1;
  if (activeLockCount > 0) return;

  const { body, documentElement } = document;
  if (prevStyles) {
    documentElement.style.overscrollBehavior = prevStyles.htmlOverscroll;
    body.style.position = prevStyles.bodyPosition;
    body.style.top = prevStyles.bodyTop;
    body.style.left = prevStyles.bodyLeft;
    body.style.right = prevStyles.bodyRight;
    body.style.width = prevStyles.bodyWidth;
    body.style.overflow = prevStyles.bodyOverflow;
    body.style.paddingRight = prevStyles.bodyPaddingRight;
    body.style.overscrollBehavior = prevStyles.bodyOverscroll;
    prevStyles = null;
  } else {
    body.style.position = '';
    body.style.top = '';
    body.style.left = '';
    body.style.right = '';
    body.style.width = '';
    body.style.overflow = '';
    body.style.paddingRight = '';
    body.style.overscrollBehavior = '';
    documentElement.style.overscrollBehavior = '';
  }
  if (!skipScrollRestore) {
    window.scrollTo(0, savedScrollY);
  }
}

/**
 * Emergency safeguard called on major phase transitions (e.g. season_end -> offseason -> season)
 * to guarantee document scrolling is never stuck fixed/locked when a modal unmounts mid-transition.
 */
export function resetBodyScrollOnPhaseChange(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeLockCount = 0;
  savedScrollY = 0;
  const { body, documentElement } = document;
  if (prevStyles) {
    documentElement.style.overscrollBehavior = prevStyles.htmlOverscroll;
    body.style.position = prevStyles.bodyPosition;
    body.style.top = prevStyles.bodyTop;
    body.style.left = prevStyles.bodyLeft;
    body.style.right = prevStyles.bodyRight;
    body.style.width = prevStyles.bodyWidth;
    body.style.overflow = prevStyles.bodyOverflow;
    body.style.paddingRight = prevStyles.bodyPaddingRight;
    body.style.overscrollBehavior = prevStyles.bodyOverscroll;
    prevStyles = null;
  } else if (body.style.position === 'fixed' || body.style.overflow === 'hidden') {
    body.style.position = '';
    body.style.top = '';
    body.style.left = '';
    body.style.right = '';
    body.style.width = '';
    body.style.overflow = '';
    body.style.paddingRight = '';
    body.style.overscrollBehavior = '';
    documentElement.style.overscrollBehavior = '';
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}

/**
 * Ref-counted mobile-safe body scroll lock for modals and popups.
 * Prevents iOS Safari / Android Chrome background scroll chaining and bottom jitter.
 */
export function useBodyScrollLock(locked = true): void {
  useEffect(() => {
    if (!locked) return;
    acquireBodyScrollLock();
    countWindow(1);
    return () => {
      countWindow(-1);
      releaseBodyScrollLock();
    };
  }, [locked]);
}

const subscribeWindows = (onChange: () => void) => {
  windowListeners.add(onChange);
  return () => {
    windowListeners.delete(onChange);
  };
};

/** v12.91.0 whether a window that holds the page still is open (every modal takes the lock above). */
export function useIsModalOpen(): boolean {
  return useSyncExternalStore(subscribeWindows, () => openWindowCount > 0, () => false);
}

/** Declarative scroll lock helper for inline conditional modals. */
export function ModalBodyLock({ active = true }: { active?: boolean }) {
  useBodyScrollLock(active);
  return null;
}
