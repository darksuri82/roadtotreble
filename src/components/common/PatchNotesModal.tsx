import { ChevronDown, X } from 'lucide-react';
import { useState } from 'react';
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

export function PatchNotesModal({ onClose }: PatchNotesModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const [showAll, setShowAll] = useState(false);
  const visibleNotes = showAll ? PATCH_NOTES : PATCH_NOTES.slice(0, PATCH_NOTES_INITIAL_COUNT);
  const hiddenCount = PATCH_NOTES.length - visibleNotes.length;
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
            <h2 className="modal-title truncate">Road To Treble 패치노트</h2>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-500 truncate">
              v1.0 출시부터 최신 {CURRENT_APP_VERSION}까지의 전체 기능·밸런스 업데이트 기록
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="패치노트 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Changelog timeline: hairline-divided entries, no card-in-card */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 sm:px-5 break-keep">
          {visibleNotes.map((entry, idx) => {
            const isLatest = idx === 0;
            return (
              <article
                key={entry.version}
                className="border-b border-line py-4 sm:py-5 last:border-b-0"
              >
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
                      className={`rounded-[3px] border px-1.5 py-px font-mono text-[9.5px] font-bold ${getTagStyle(entry.tag)}`}
                    >
                      {entry.tag}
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
                  {entry.sections.map((sec) => (
                    <div
                      key={sec.category}
                      className="border-l border-line-strong pl-3"
                    >
                      <div className="text-[11px] font-extrabold text-slate-200">
                        {renderInline(sec.category)}
                      </div>
                      <ul className="mt-1 space-y-1 text-xs text-slate-400 leading-relaxed list-disc pl-4 marker:text-slate-600">
                        {sec.items.map((item) => (
                          <li key={item}>{renderInline(item)}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
          {hiddenCount > 0 && (
            <div className="py-4 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                이전 기록 {hiddenCount}개 더 보기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
