import { ChevronDown, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../../data/patchNotes';
import type { PatchNoteEntry } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { cleanPatchNoteText } from '../../utils/patchNoteDisplay';

/** v12.66: the newest entries open; older ones come in on request (the full log is 1,000+ lines). */
export const PATCH_NOTES_INITIAL_COUNT = 12;

interface PatchNotesModalProps {
  onClose: () => void;
}

const TAG_LABEL: Record<PatchNoteEntry['tag'], string> = {
  LATEST: '최신',
  MAJOR: '대형',
  FEATURE: '기능',
  BALANCE: '밸런스',
};

/** "v12.87.0" → "v12": older entries are grouped by major version. */
function majorVersionKey(version: string): string {
  const m = /^v?(\d+)/.exec(version.trim());
  return m ? `v${m[1]}` : version;
}

// Monochrome release tags: only the latest entry carries the turf accent, major releases the gold one
function getTagStyle(tag: PatchNoteEntry['tag']): string {
  switch (tag) {
    case 'LATEST':
      return 'border-emerald-500/50 text-emerald-300';
    case 'MAJOR':
      return 'border-amber-400/45 text-amber-300';
    case 'BALANCE':
    case 'FEATURE':
    default:
      return 'border-line-strong text-slate-400';
  }
}

/** Renders the `**bold**` / `code` markers used in patch note copy instead of showing raw symbols. */
function renderInline(raw: string): ReactNode[] {
  const text = cleanPatchNoteText(raw);
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-slate-200">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="font-mono text-[0.92em] text-slate-300">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

/** A note about the project's own checks (or one with nothing left once file names are out) says nothing to a player. */
const CHECK_ONLY_LABEL = /^\*\*[^*]*(?:자체 점검|테스트)[^*]*\*\*/;
function isPlayerFacingNote(raw: string): boolean {
  const text = cleanPatchNoteText(raw);
  return /[0-9A-Za-z가-힣]/.test(text) && !CHECK_ONLY_LABEL.test(text);
}

export function PatchNotesModal({ onClose }: PatchNotesModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set());
  const visibleNotes = PATCH_NOTES.slice(0, PATCH_NOTES_INITIAL_COUNT);
  const olderGroups = useMemo(() => {
    const groups: { key: string; entries: PatchNoteEntry[] }[] = [];
    for (const entry of PATCH_NOTES.slice(PATCH_NOTES_INITIAL_COUNT)) {
      const key = majorVersionKey(entry.version);
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.entries.push(entry);
      else groups.push({ key, entries: [entry] });
    }
    return groups;
  }, []);
  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const renderEntry = (entry: PatchNoteEntry, isLatest: boolean) => (
    <article key={entry.version} className="border-b border-line py-4 sm:py-5 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
          <span
            className={`font-display text-lg font-bold tabular-nums ${
              isLatest ? 'text-white' : 'text-slate-300'
            }`}
          >
            {entry.version}
          </span>
          <span
            className={`rounded-[3px] border px-1.5 py-px text-[10px] font-bold ${getTagStyle(entry.tag)}`}
          >
            {TAG_LABEL[entry.tag] ?? entry.tag}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
          {entry.date}
        </span>
      </div>
      <h3
        className={`mt-1.5 text-sm font-extrabold leading-snug ${
          isLatest ? 'hud-title' : 'text-slate-200'
        }`}
      >
        {cleanPatchNoteText(entry.codename)}
      </h3>

      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        {cleanPatchNoteText(entry.summary)}
      </p>

      <div className="mt-3 space-y-3">
        {entry.sections.map((sec) => {
          const items = sec.items.filter(isPlayerFacingNote);
          if (items.length === 0) return null;
          return (
            <div key={sec.category} className="border-l border-line-strong pl-3">
              <div className="text-[11px] font-extrabold text-slate-200">
                {renderInline(sec.category)}
              </div>
              <ul className="mt-1 space-y-1 text-xs text-slate-400 leading-relaxed list-disc pl-4 marker:text-slate-600">
                {items.map((item) => (
                  <li key={item}>{renderInline(item)}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </article>
  );
  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="modal-panel flex w-full max-w-3xl max-h-[90dvh] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header sm:px-5">
          <div className="min-w-0">
            <h2 className="modal-title truncate">패치노트</h2>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-500 truncate">
              v1.0부터 {CURRENT_APP_VERSION}까지 전체 기록
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Changelog timeline: hairline-divided entries, no card-in-card */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 sm:px-5 break-keep">
          {visibleNotes.map((entry, idx) => renderEntry(entry, idx === 0))}
          {olderGroups.length > 0 && (
            <div className="space-y-2 py-4">
              <div className="text-[11px] font-bold text-slate-500">이전 기록</div>
              {olderGroups.map((group) => {
                const open = openGroups.has(group.key);
                const first = group.entries[group.entries.length - 1];
                const last = group.entries[0];
                return (
                  <div key={group.key} className="rounded-md border border-line">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={open}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      <span className="min-w-0 truncate">
                        <strong className="font-display text-sm text-slate-200">{group.key}</strong>
                        <span className="ml-2 font-mono text-[11px] text-slate-500 tabular-nums">
                          {first.version} ~ {last.version} · {group.entries.length}개
                        </span>
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <div className="border-t border-line px-3">
                        {group.entries.map((entry) => renderEntry(entry, false))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
