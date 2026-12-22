import type { CSSProperties, ReactNode } from 'react';

export interface GuideColumn {
  label: string;
  /** How the column reads on a phone: the row's name, a short "label value" pair (default), or a line of its own. */
  phone?: 'name' | 'pair' | 'line';
  /** On a phone the label is shown in front of the value unless the value explains itself. */
  hideLabelOnPhone?: boolean;
  align?: 'center';
}

/**
 * A small table that never needs sideways scrolling: columns from 640px up, and on a phone each row folds
 * into its name, the short values next to it, and the long explanation on the next line.
 */
export function GuideTable({
  columns,
  template,
  rows,
  label,
}: {
  columns: readonly GuideColumn[];
  /** grid-template-columns from 640px up, e.g. "6rem 5rem 1fr" */
  template: string;
  rows: readonly { key: string; cells: readonly ReactNode[] }[];
  label: string;
}) {
  return (
    <div
      role="table"
      aria-label={label}
      className="border-y border-line text-[11px] leading-relaxed tabular-nums break-keep"
      style={{ '--guide-cols': template } as CSSProperties}
    >
      <div
        role="row"
        className="hidden gap-x-3 border-b border-line-strong py-1.5 text-slate-500 sm:grid sm:grid-cols-(--guide-cols)"
      >
        {columns.map((c) => (
          <span key={c.label} role="columnheader" className={`font-bold ${c.align === 'center' ? 'text-center' : ''}`}>
            {c.label}
          </span>
        ))}
      </div>
      <div role="rowgroup" className="divide-y divide-line">
        {rows.map((row) => (
          <div
            key={row.key}
            role="row"
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 sm:grid sm:grid-cols-(--guide-cols)"
          >
            {row.cells.map((cell, i) => {
              const col = columns[i];
              const phone = col.phone ?? (i === 0 ? 'name' : 'pair');
              return (
                <div
                  key={col.label}
                  role="cell"
                  className={`min-w-0 ${phone === 'line' ? 'basis-full sm:basis-auto' : ''} ${
                    col.align === 'center' ? 'sm:text-center' : ''
                  }`}
                >
                  {phone !== 'name' && !col.hideLabelOnPhone && (
                    <span className="mr-1.5 text-slate-500 sm:hidden">{col.label}</span>
                  )}
                  {cell}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
