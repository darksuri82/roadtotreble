import { REF_TAG_TONE_CLASS, type RefTag } from './touchlineReference';

/** v12.83 small gain / cost / info tags under a call (green = what it buys, rose = what it costs) */
export function RefTagChips({ tags, className = '' }: { tags: readonly RefTag[]; className?: string }) {
  if (tags.length === 0) return null;
  return (
    <div className={`flex min-w-0 flex-wrap gap-1 ${className}`}>
      {tags.map((t) => (
        <span
          key={`${t.tone}-${t.text}`}
          className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-bold leading-[1.35] tabular-nums whitespace-nowrap ${REF_TAG_TONE_CLASS[t.tone]}`}
        >
          {t.text}
        </span>
      ))}
    </div>
  );
}
