import { BookOpen, HelpCircle, X } from 'lucide-react';
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  GUIDE_TAB_LABELS,
  type GuideTabId,
  guideSectionLabel,
  openSystemGuide,
} from '../guide/guideNavigation';
import { keepScoreTogether } from '../../utils/numberFormat';

interface InfoHelpButtonProps {
  title: string;
  items?: string[];
  children?: ReactNode;
  align?: 'left' | 'right' | 'center';
  label?: string;
  size?: 'xs' | 'sm';
  className?: string;
  /** Optional deep-link tab in SystemGuideModal */
  guideTab?: GuideTabId;
  /** Optional `guide-*` anchor inside guideTab: the guide opens scrolled to that section */
  guideSection?: string;
  guideLinkLabel?: string;
  /** Optional custom width class (defaults to w-[min(21rem,calc(100vw-1.5rem))]) */
  popoverWidthClass?: string;
}

/**
 * Compact clickable `?` popover button for tucking rule explanations,
 * formulas, and tips neatly out of gameplay screens on both PC and mobile.
 * Automatically clamps horizontal position within the viewport so mobile
 * popovers never clip off-screen.
 */
/** v12.76 swallows the one click that follows a closing outside tap (gone on its own if none comes). */
const CLOSE_TAP_SWALLOW_MS = 700;
function swallowNextClick(): void {
  if (typeof document === 'undefined') return;
  let timer = 0;
  const swallow = (ev: MouseEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    document.removeEventListener('click', swallow, true);
    window.clearTimeout(timer);
  };
  document.addEventListener('click', swallow, true);
  timer = window.setTimeout(() => document.removeEventListener('click', swallow, true), CLOSE_TAP_SWALLOW_MS);
}

export function InfoHelpButton({
  title,
  items,
  children,
  align = 'right',
  label,
  size = 'xs',
  className = '',
  guideTab,
  guideSection,
  guideLinkLabel,
  popoverWidthClass = 'w-[min(21rem,calc(100vw-1.5rem))]',
}: InfoHelpButtonProps) {
  const [open, setOpen] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const [openUp, setOpenUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        // v12.76 the tap that closes the popover is only that: its click does not also press what is under it
        swallowNextClick();
        setOpen(false);
      }
    };
    // v12.88 Escape closes only the popover: caught first (capture) so the modal under it stays open
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const clampToViewport = () => {
      const el = popoverRef.current;
      const root = rootRef.current;
      if (!el) return;
      const prevTransform = el.style.transform;
      el.style.transform = '';
      const rect = el.getBoundingClientRect();
      el.style.transform = prevTransform;

      const margin = 12;
      let delta = 0;
      if (rect.left < margin) {
        delta = margin - rect.left;
      } else if (rect.right > window.innerWidth - margin) {
        delta = window.innerWidth - margin - rect.right;
      }
      setShiftX(Math.round(delta));

      if (root) {
        const triggerRect = root.getBoundingClientRect();
        const spaceBelow = window.innerHeight - triggerRect.bottom - margin;
        const spaceAbove = triggerRect.top - margin;
        setOpenUp(rect.height > spaceBelow && spaceAbove > spaceBelow);
      }
    };

    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [open, align]);

  const alignClass =
    align === 'left'
      ? 'left-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'right-0';

  const btnClass =
    size === 'sm'
      ? 'min-h-[26px] min-w-[26px] px-2 text-[11px] gap-1'
      : 'min-h-[24px] min-w-[24px] px-1.5 text-[10px] gap-0.5';

  return (
    <div ref={rootRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShiftX(0);
          setOpenUp(false);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`${title} 도움말`}
        title={title}
        className={`hit-40 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer touch-manipulation ${btnClass} ${
          open
            ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
            : 'border-line-strong bg-panel text-slate-400 hover:border-slate-500 hover:text-slate-200'
        }`}
      >
        <HelpCircle
          className={
            size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'
          }
        />
        {label && (
          <span className="font-semibold whitespace-nowrap">{label}</span>
        )}
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          style={
            shiftX !== 0
              ? { transform: `translateX(${shiftX}px)` }
              : undefined
          }
          className={`pop-rise absolute ${openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} z-[65] max-h-[min(65dvh,24rem)] overflow-y-auto overscroll-contain touch-pan-y rounded-lg border border-line-strong bg-panel p-3 text-left shadow-2xl break-keep ${popoverWidthClass} ${alignClass}`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5 mb-2">
            <span className="text-[11px] font-bold text-slate-100">
              {title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="modal-close -mr-1 shrink-0"
              aria-label="닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {items && items.length > 0 && (
            <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-300">
              {items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400/80" />
                  <span>{keepScoreTogether(item)}</span>
                </li>
              ))}
            </ul>
          )}
          {children}
          {guideTab && (
            <div className="mt-2.5 pt-2 border-t border-line flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openSystemGuide(guideTab, guideSection);
                }}
                className="btn-ghost min-h-9 border-emerald-500/35 px-2.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10 transition-colors duration-150"
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                {guideLinkLabel ??
                  `가이드북 · ${guideSectionLabel(guideTab, guideSection) ?? GUIDE_TAB_LABELS[guideTab]} →`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
