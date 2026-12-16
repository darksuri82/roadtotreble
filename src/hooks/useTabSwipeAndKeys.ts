import type { RefObject, TouchEvent as ReactTouchEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';

export const SWIPE_MIN_DX = 56;
export const SWIPE_AXIS_RATIO = 1.6;

export type HorizontalSwipeDirection = 'left' | 'right' | null;

/**
 * Pure gesture classifier: requires strong horizontal intent (`|dx| >= 56px` AND `|dx| > |dy| * 1.6`)
 * so normal vertical scrolling never accidentally switches tabs or slides.
 * Never attaches a blocking `touchmove` preventDefault listener so native vertical scroll always wins.
 */
export function evaluateHorizontalSwipe(
  dx: number,
  dy: number,
): HorizontalSwipeDirection {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < SWIPE_MIN_DX) return null;
  if (absX <= absY * SWIPE_AXIS_RATIO) return null;
  return dx < 0 ? 'left' : 'right';
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function shouldIgnoreSwipeTarget(
  target: EventTarget | null,
  boundaryEl: HTMLElement | null,
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (isEditableElement(target)) return true;
  if (target.closest('[data-no-swipe]')) return true;

  // Walk up from touch target to boundary and ignore if inside an actually horizontally scrollable region
  let cur: HTMLElement | null = target;
  while (cur && cur !== boundaryEl) {
    if (cur.hasAttribute('data-no-swipe')) return true;
    const style = window.getComputedStyle(cur);
    const ox = style.overflowX;
    if (
      (ox === 'auto' || ox === 'scroll') &&
      cur.scrollWidth > cur.clientWidth + 2
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function getNumericZIndex(el: Element): number {
  const z = window.getComputedStyle(el).zIndex;
  const parsed = Number.parseInt(z, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Checks whether a container element is covered by a higher / later `.modal-backdrop`.
 * - If inside a `.modal-backdrop`: true when another `.modal-backdrop` sits above it.
 * - If outside any `.modal-backdrop` (page-level view): true when ANY `.modal-backdrop` is mounted.
 */
export function isCoveredByHigherModal(
  containerEl: HTMLElement | null,
  isModalFallback = false,
): boolean {
  if (typeof document === 'undefined') return false;
  const backdrops = Array.from(document.querySelectorAll('.modal-backdrop'));
  if (backdrops.length === 0) return false;

  const ownBackdrop = containerEl?.closest('.modal-backdrop') ?? null;
  if (!ownBackdrop) {
    return isModalFallback ? false : true;
  }

  let topBackdrop = backdrops[0];
  let topZ = getNumericZIndex(topBackdrop);
  for (let i = 1; i < backdrops.length; i += 1) {
    const z = getNumericZIndex(backdrops[i]);
    if (z >= topZ) {
      topZ = z;
      topBackdrop = backdrops[i];
    }
  }
  return ownBackdrop !== topBackdrop;
}

export interface UseSwipeAndArrowKeysOptions {
  enabled?: boolean;
  swipeEnabled?: boolean;
  keysEnabled?: boolean;
  isModal?: boolean;
  containerRef?: RefObject<HTMLElement | null>;
  onPrev: () => void;
  onNext: () => void;
  onEscape?: () => void;
}

export interface SwipeTouchHandlers {
  onTouchStart: (e: ReactTouchEvent<HTMLElement>) => void;
  onTouchEnd: (e: ReactTouchEvent<HTMLElement>) => void;
  onTouchCancel: () => void;
}

export function useSwipeAndArrowKeys({
  enabled = true,
  swipeEnabled = true,
  keysEnabled = true,
  isModal = false,
  containerRef,
  onPrev,
  onNext,
  onEscape,
}: UseSwipeAndArrowKeysOptions): SwipeTouchHandlers {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const onPrevRef = useRef(onPrev);
  const onNextRef = useRef(onNext);
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onPrevRef.current = onPrev;
    onNextRef.current = onNext;
    onEscapeRef.current = onEscape;
  }, [onPrev, onNext, onEscape]);

  useEffect(() => {
    if (!enabled || !keysEnabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

      if (e.key === 'Escape' && onEscapeRef.current) {
        if (isCoveredByHigherModal(containerRef?.current ?? null, isModal)) {
          return;
        }
        e.preventDefault();
        onEscapeRef.current();
        return;
      }

      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }
      if (isCoveredByHigherModal(containerRef?.current ?? null, isModal)) {
        return;
      }

      e.preventDefault();
      if (e.key === 'ArrowLeft') {
        onPrevRef.current();
      } else {
        onNextRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, keysEnabled, isModal, containerRef]);

  const onTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      if (!enabled || !swipeEnabled) {
        touchStartRef.current = null;
        return;
      }
      if (e.touches.length !== 1) {
        touchStartRef.current = null;
        return;
      }
      const boundary = containerRef?.current ?? (e.currentTarget as HTMLElement);
      if (shouldIgnoreSwipeTarget(e.target, boundary)) {
        touchStartRef.current = null;
        return;
      }
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    },
    [enabled, swipeEnabled, containerRef],
  );

  const onTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || !enabled || !swipeEnabled) return;
      if (e.touches.length > 0) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dir = evaluateHorizontalSwipe(dx, dy);
      if (dir === 'left') {
        onNextRef.current();
      } else if (dir === 'right') {
        onPrevRef.current();
      }
    },
    [enabled, swipeEnabled],
  );

  const onTouchCancel = useCallback(() => {
    touchStartRef.current = null;
  }, []);

  return { onTouchStart, onTouchEnd, onTouchCancel };
}

export interface UseTabSwipeAndKeysOptions<T extends string> {
  tabs: readonly T[];
  activeTab: T;
  onChangeTab: (nextTab: T) => void;
  loop?: boolean;
  enabled?: boolean;
  swipeEnabled?: boolean;
  keysEnabled?: boolean;
  isModal?: boolean;
  containerRef?: RefObject<HTMLElement | null>;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  onEscape?: () => void;
}

export function useTabSwipeAndKeys<T extends string>({
  tabs,
  activeTab,
  onChangeTab,
  loop = false,
  enabled = true,
  swipeEnabled = true,
  keysEnabled = true,
  isModal = false,
  containerRef,
  scrollContainerRef,
  onEscape,
}: UseTabSwipeAndKeysOptions<T>): SwipeTouchHandlers {
  const stepTab = useCallback(
    (delta: -1 | 1) => {
      if (tabs.length <= 1) return;
      const idx = tabs.indexOf(activeTab);
      if (idx < 0) return;
      const nextIdx = loop
        ? (idx + delta + tabs.length) % tabs.length
        : Math.max(0, Math.min(tabs.length - 1, idx + delta));
      if (nextIdx === idx) return;
      onChangeTab(tabs[nextIdx]);
      if (scrollContainerRef?.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    [tabs, activeTab, onChangeTab, loop, scrollContainerRef],
  );

  const onPrev = useCallback(() => stepTab(-1), [stepTab]);
  const onNext = useCallback(() => stepTab(1), [stepTab]);

  return useSwipeAndArrowKeys({
    enabled,
    swipeEnabled,
    keysEnabled,
    isModal,
    containerRef,
    onPrev,
    onNext,
    onEscape,
  });
}

/**
 * Lightweight top-most-aware Escape key closer for modals without tab navigation.
 */
// ---------------------------------------------------------------------------
// v12.61: hardware / browser back closes the top modal instead of leaving the app.
// Each open modal owns one history entry; closing it from the UI removes that entry again.
// ---------------------------------------------------------------------------
interface BackCloseEntry {
  id: number;
  handle: () => void;
  active: boolean;
}
const backCloseStack: BackCloseEntry[] = [];
let backCloseSeq = 0;
let backCloseIgnorePops = 0;
let backCloseListening = false;

function pushBackCloseHistory(id: number): void {
  try {
    window.history.pushState({ ...window.history.state, rttModal: id }, '');
  } catch {
    /* history unavailable (sandboxed iframe) */
  }
}

function onBackClosePopState(): void {
  if (backCloseIgnorePops > 0) {
    backCloseIgnorePops -= 1;
    return;
  }
  const top = backCloseStack.pop();
  if (!top) return;
  top.handle();
  // A handler may keep the modal open (e.g. it opened a confirm step) — give it its entry back.
  window.setTimeout(() => {
    if (top.active && !backCloseStack.includes(top)) {
      backCloseStack.push(top);
      pushBackCloseHistory(top.id);
    }
  }, 0);
}

function registerBackClose(handle: () => void): () => void {
  if (typeof window === 'undefined' || !window.history) return () => {};
  if (!backCloseListening) {
    window.addEventListener('popstate', onBackClosePopState);
    backCloseListening = true;
  }
  backCloseSeq += 1;
  const entry: BackCloseEntry = { id: backCloseSeq, handle, active: true };
  backCloseStack.push(entry);
  pushBackCloseHistory(entry.id);
  return () => {
    entry.active = false;
    const idx = backCloseStack.indexOf(entry);
    if (idx < 0) return; // already consumed by a back press
    backCloseStack.splice(idx, 1);
    const state = window.history.state as { rttModal?: number } | null;
    if (state?.rttModal === entry.id) {
      backCloseIgnorePops += 1;
      window.history.back();
    }
  };
}

export function useModalEscape(
  onClose: () => void,
  enabled = true,
  containerRef?: RefObject<HTMLElement | null>,
  options: { historyBack?: boolean } = {},
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const historyBack = options.historyBack ?? true;
  useEffect(() => {
    if (!enabled || !historyBack) return;
    return registerBackClose(() => onCloseRef.current());
  }, [enabled, historyBack]);

  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (isCoveredByHigherModal(containerRef?.current ?? null, true)) return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, containerRef]);
}
