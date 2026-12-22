import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';

interface SwipeTableProps {
  children: ReactNode;
  className?: string;
  /** Keeps the first column in place while the rest slides under it. */
  pinFirst?: boolean;
}

/**
 * Wide record table on a narrow screen: while columns are still hidden on the right, that edge fades and a
 * short line says there is more. Nothing is drawn when the table fits. The fade stays thinner than a cell's
 * padding, so the last column on the first screen keeps its digits readable.
 */
export function SwipeTable({ children, className = '', pinFirst = true }: SwipeTableProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    const hidden = el.scrollWidth - el.clientWidth;
    setWide(hidden > 4);
    setAtEnd(el.scrollLeft >= hidden - 4);
  }, []);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div className="min-w-0">
      {wide && (
        <div aria-hidden="true" className="flex justify-end pb-1 text-[11px] font-semibold text-slate-400">
          옆으로 더 보기 →
        </div>
      )}
      <div className="relative">
        <div
          ref={boxRef}
          onScroll={measure}
          data-no-swipe="true"
          className={`overflow-x-auto overscroll-x-contain ${wide && pinFirst ? 'swipe-table-pin' : ''} ${className}`}
        >
          {children}
        </div>
        {wide && !atEnd && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-px right-px z-[2] w-2.5 rounded-r-md bg-linear-to-l from-canvas to-transparent"
          />
        )}
      </div>
    </div>
  );
}
