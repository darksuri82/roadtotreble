import type { ReactNode } from 'react';

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** small count / status after the label */
  badge?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
  /** DOM id of the segment's button (tests and deep links) */
  buttonId?: string;
}

type SegTone = 'emerald' | 'sky' | 'amber' | 'rose' | 'neutral';

const PILL_TONE: Record<SegTone, { indicator: string; active: string }> = {
  emerald: { indicator: 'bg-emerald-500/14 border border-emerald-400/45', active: 'text-emerald-100' },
  sky: { indicator: 'bg-sky-500/14 border border-sky-400/45', active: 'text-sky-100' },
  amber: { indicator: 'bg-amber-500/14 border border-amber-400/45', active: 'text-amber-100' },
  rose: { indicator: 'bg-rose-500/14 border border-rose-400/45', active: 'text-rose-100' },
  neutral: { indicator: 'bg-hover border border-line-strong', active: 'text-white' },
};

const UNDERLINE_TONE: Record<SegTone, string> = {
  emerald: 'bg-emerald-400',
  sky: 'bg-sky-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  neutral: 'bg-slate-300',
};

interface SegmentedTabsProps<T extends string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** pill: a sliding chip behind the active segment; underline: a sliding bar under it */
  variant?: 'pill' | 'underline';
  size?: 'sm' | 'md';
  tone?: SegTone;
  /** tabs: a tablist (role=tab, aria-selected); toggle: one of a set of settings (a group, aria-pressed) */
  semantics?: 'tabs' | 'toggle';
  className?: string;
}

/**
 * v12.83 one segmented control for the whole game: equal-width segments with a single indicator that
 * slides to the picked one (transform only, no measuring). Keyboard: the segments are plain buttons in
 * a tablist, so Tab / Enter work as everywhere else.
 */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'pill',
  size = 'md',
  tone = 'neutral',
  semantics = 'tabs',
  className = '',
}: SegmentedTabsProps<T>) {
  const isToggle = semantics === 'toggle';
  const roleOf = (active: boolean) =>
    isToggle ? { 'aria-pressed': active } : { role: 'tab' as const, 'aria-selected': active };
  const n = Math.max(1, items.length);
  const idx = Math.max(
    0,
    items.findIndex((it) => it.id === value),
  );
  const indicatorStyle = { width: `${100 / n}%`, transform: `translateX(${idx * 100}%)` };
  // a phone gets a 36px target even at the small size (one-handed play)
  const h = size === 'sm' ? 'min-h-9 sm:min-h-8 text-[11px]' : 'min-h-9 text-[12px]';

  if (variant === 'underline') {
    return (
      <div className={`seg-track border-b border-line ${className}`} role={isToggle ? 'group' : 'tablist'} aria-label={ariaLabel}>
        <span aria-hidden className={`seg-underline ${UNDERLINE_TONE[tone]}`} style={indicatorStyle} />
        {items.map((it) => {
          const active = it.id === value;
          return (
            <button
              key={it.id}
              id={it.buttonId}
              type="button"
              {...roleOf(active)}
              disabled={it.disabled}
              title={it.title}
              onClick={() => onChange(it.id)}
              className={`inline-flex min-w-0 items-center justify-center gap-1.5 px-2 py-2 font-bold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${h} ${
                active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {it.icon}
              <span className="min-w-0 truncate">{it.label}</span>
              {it.badge}
            </button>
          );
        })}
      </div>
    );
  }

  const t = PILL_TONE[tone];
  return (
    <div className={`rounded-lg bg-canvas p-0.5 border border-line ${className}`}>
      <div className="seg-track" role={isToggle ? 'group' : 'tablist'} aria-label={ariaLabel}>
        <span aria-hidden className={`seg-indicator ${t.indicator}`} style={indicatorStyle} />
        {items.map((it) => {
          const active = it.id === value;
          return (
            <button
              key={it.id}
              id={it.buttonId}
              type="button"
              {...roleOf(active)}
              disabled={it.disabled}
              title={it.title}
              onClick={() => onChange(it.id)}
              className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-md px-1.5 font-bold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${h} ${
                active ? t.active : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {it.icon}
              <span className="min-w-0 truncate">{it.label}</span>
              {it.badge}
            </button>
          );
        })}
      </div>
    </div>
  );
}
