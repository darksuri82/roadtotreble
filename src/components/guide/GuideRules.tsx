import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** A list of rules: a short name on the left, what happens on the right (stacked on phones). */
export function GuideRules({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-line border-y border-line">{children}</dl>;
}

export function GuideRule({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-3 gap-y-0.5 py-2 text-[11px] leading-relaxed sm:grid-cols-[8.5rem_1fr]">
      <dt className="font-bold text-slate-100 break-keep">{name}</dt>
      <dd className="min-w-0 text-slate-300 break-keep">{children}</dd>
    </div>
  );
}

/** Rules most readers skip: closed until asked for. */
export function GuideFold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b border-line">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 py-2 text-[11px] font-bold text-slate-200 hover:text-white [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown
          className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}
