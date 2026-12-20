import type { RefObject, TouchEvent as ReactTouchEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';

export const SWIPE_MIN_DX = 56;
export const SWIPE_AXIS_RATIO = 1.6;
/** v12.76 the gesture picks its axis once it has moved this far (px), horizontal only past this ratio. */
export const SWIPE_AXIS_LOCK_PX = 10;
export const SWIPE_AXIS_LOCK_RATIO = 1.2;
/** v12.76 the panel follows the finger at this share of its travel, up to this far (px). */
export const SWIPE_DRAG_FOLLOW = 0.4;
export const SWIPE_DRAG_MAX_PX = 72;
/** v12.76 the settle back / slide in after the swipe (ms) and how far the new page slides in from (px). */
export const SWIPE_SETTLE_MS = 190;
export const SWIPE_SLIDE_IN_PX = 28;

/** 'h' / 'v' once the gesture has moved far enough to tell, null before. */
export function resolveSwipeAxisLock(dx: number, dy: number): 'h' | 'v' | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < SWIPE_AXIS_LOCK_PX) return null;
  return absX > absY * SWIPE_AXIS_LOCK_RATIO ? 'h' : 'v';
}

/** The panel's offset (px) for a finger travel of `dx`: a damped follow that eases into its limit. */
export function resolveSwipeDragOffset(dx: number): number {
  const raw = dx * SWIPE_DRAG_FOLLOW;
  return SWIPE_DRAG_MAX_PX * Math.tanh(raw / SWIPE_DRAG_MAX_PX);
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** Writes the drag offset with the independent `translate` property (an element's own transform stays). */
function setDragStyle(el: HTMLElement, x: number, opacity: number, transitionMs: number): void {
  el.style.transition = transitionMs > 0 ? `translate ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${transitionMs}ms ease-out` : 'none';
  el.style.translate = x === 0 ? '' : `${x}px 0`;
  el.style.opacity = opacity >= 1 ? '' : String(opacity);
}

/**
 * v12.84 the part of a swipe host that actually moves: its `[data-swipe-body]` descendant (the tab body),
 * so the header, the tab bar and any fixed shell stay put. A host without one moves as a whole.
 */
export const SWIPE_BODY_SELECTOR = '[data-swipe-body]';

export function resolveSwipeBody(host: HTMLElement): HTMLElement {
  return host.querySelector<HTMLElement>(SWIPE_BODY_SELECTOR) ?? host;
}

/** inline overflow-x a clipped parent had before the gesture, so letting go restores it exactly */
const swipeClipPrev = new WeakMap<HTMLElement, string>();

/**
 * v12.84 while the body is off its place its parent clips sideways, so the slide stays inside the panel
 * (only for the length of the gesture: a popover reaching past the edge is never cut the rest of the time).
 */
function setSwipeClip(body: HTMLElement, host: HTMLElement, on: boolean): void {
  if (body === host) return;
  const clip = body.parentElement;
  if (!clip) return;
  if (on) {
    if (swipeClipPrev.has(clip)) return;
    swipeClipPrev.set(clip, clip.style.overflowX);
    clip.style.overflowX = 'clip';
    return;
  }
  const prev = swipeClipPrev.get(clip);
  if (prev === undefined) return;
  swipeClipPrev.delete(clip);
  clip.style.overflowX = prev;
}

function clearDragStyleLater(el: HTMLElement, ms: number, host: HTMLElement): number {
  return window.setTimeout(() => {
    el.style.transition = '';
    el.style.translate = '';
    el.style.opacity = '';
    setSwipeClip(el, host, false);
  }, ms + 30);
}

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
  /** v12.76 the panel follows a horizontally locked finger (passive: vertical scroll stays native). */
  onTouchMove: (e: ReactTouchEvent<HTMLElement>) => void;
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
  const touchStartRef = useRef<{
    x: number;
    y: number;
    target: EventTarget | null;
    el: HTMLElement;
    /** the moving tab body, picked once the gesture locks horizontal */
    body: HTMLElement | null;
    boundary: HTMLElement;
    axis: 'h' | 'v' | null;
  } | null>(null);
  const dragRafRef = useRef(0);
  const dragXRef = useRef(0);
  const settleTimerRef = useRef(0);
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
      // v12.76 only the cheap guards here: the ancestor style walk waits for a horizontal lock (it forced a
      // style recalc on every tap)
      if (isEditableElement(e.target)) {
        touchStartRef.current = null;
        return;
      }
      const el = e.currentTarget as HTMLElement;
      const boundary = containerRef?.current ?? el;
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, target: e.target, el, body: null, boundary, axis: null };
    },
    [enabled, swipeEnabled, containerRef],
  );

  const settleBack = useCallback((el: HTMLElement, host: HTMLElement) => {
    window.cancelAnimationFrame(dragRafRef.current);
    if (dragXRef.current === 0) {
      setSwipeClip(el, host, false);
      return;
    }
    dragXRef.current = 0;
    setDragStyle(el, 0, 1, SWIPE_SETTLE_MS);
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = clearDragStyleLater(el, SWIPE_SETTLE_MS, host);
  }, []);

  const onTouchMove = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      if (!start || !enabled || !swipeEnabled || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (start.axis === null) {
        const axis = resolveSwipeAxisLock(dx, dy);
        if (axis === null) return;
        if (axis === 'h' && shouldIgnoreSwipeTarget(start.target, start.boundary)) {
          touchStartRef.current = null;
          return;
        }
        start.axis = axis;
      }
      if (start.axis !== 'h' || prefersReducedMotion()) return;
      const body = start.body ?? resolveSwipeBody(start.el);
      if (!start.body) setSwipeClip(body, start.el, true);
      start.body = body;
      dragXRef.current = resolveSwipeDragOffset(dx);
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = window.requestAnimationFrame(() => {
        const x = dragXRef.current;
        setDragStyle(body, x, 1 - Math.min(0.22, Math.abs(x) / 330), 0);
      });
    },
    [enabled, swipeEnabled],
  );

  const onTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) return;
      const dragged = start.body;
      if (!enabled || !swipeEnabled || e.touches.length > 0) {
        if (dragged) settleBack(dragged, start.el);
        return;
      }
      const touch = e.changedTouches[0];
      // a gesture that locked vertical was a scroll: it never turns the page
      if (!touch || start.axis === 'v') {
        if (dragged) settleBack(dragged, start.el);
        return;
      }
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const dir = evaluateHorizontalSwipe(dx, dy);
      if (dir === null) {
        if (dragged) settleBack(dragged, start.el);
        return;
      }
      if (dir === 'left') {
        onNextRef.current();
      } else {
        onPrevRef.current();
      }
      // v12.76 the next page slides in from the side the finger left
      window.cancelAnimationFrame(dragRafRef.current);
      window.clearTimeout(settleTimerRef.current);
      dragXRef.current = 0;
      const host = start.el;
      if (dragged) {
        setDragStyle(dragged, 0, 1, 0);
        setSwipeClip(dragged, host, false);
      }
      if (prefersReducedMotion()) return;
      const fromX = dir === 'left' ? SWIPE_SLIDE_IN_PX : -SWIPE_SLIDE_IN_PX;
      // v12.84 the body is looked up again once the new tab has rendered (a keyed body is a new element)
      dragRafRef.current = window.requestAnimationFrame(() => {
        if (!host.isConnected) return;
        const body = resolveSwipeBody(host);
        setSwipeClip(body, host, true);
        setDragStyle(body, fromX, 0.55, 0);
        dragRafRef.current = window.requestAnimationFrame(() => {
          setDragStyle(body, 0, 1, SWIPE_SETTLE_MS);
          settleTimerRef.current = clearDragStyleLater(body, SWIPE_SETTLE_MS, host);
        });
      });
    },
    [enabled, swipeEnabled, settleBack],
  );

  const onTouchCancel = useCallback(() => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (start?.body) settleBack(start.body, start.el);
  }, [settleBack]);

  useEffect(
    () => () => {
      window.cancelAnimationFrame(dragRafRef.current);
      window.clearTimeout(settleTimerRef.current);
    },
    [],
  );

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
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
