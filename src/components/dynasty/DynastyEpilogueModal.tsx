import { ChevronLeft, ChevronRight, Clapperboard, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  DynastyEpilogueChapter,
  DynastyEpilogueChipTone,
} from '../../engine/dynastyEpilogueEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { ManagerAvatarConfig } from '../../types/game';
import { PixelDynastyEpilogueSvg } from './PixelDynastyEpilogueSvg';

const SEEN_MEMORY = new Set<string>();

function seenKey(id: string): string {
  return `rtt_dynasty_epilogue_seen_${id}`;
}

/** Per-viewer convenience flag so the epilogue auto-plays only once per dynasty. */
export function hasSeenDynastyEpilogue(id: string): boolean {
  if (SEEN_MEMORY.has(id)) return true;
  try {
    return window.localStorage.getItem(seenKey(id)) === '1';
  } catch {
    return false;
  }
}

export function markDynastyEpilogueSeen(id: string): void {
  SEEN_MEMORY.add(id);
  try {
    window.localStorage.setItem(seenKey(id), '1');
  } catch {
    // storage unavailable (private mode) — in-memory flag still prevents re-open this session
  }
}

const CHIP_TONE: Record<DynastyEpilogueChipTone, { box: string; value: string }> = {
  gold: { box: 'border-amber-400/30 bg-amber-500/8', value: 'text-amber-300' },
  emerald: { box: 'border-emerald-500/25 bg-emerald-500/8', value: 'text-emerald-300' },
  ember: { box: 'border-rose-500/30 bg-rose-500/8', value: 'text-orange-300' },
  sky: { box: 'border-sky-500/25 bg-sky-500/8', value: 'text-sky-300' },
  slate: { box: 'border-slate-800 bg-[#111822]', value: 'text-slate-100' },
};

export interface DynastyEpilogueModalProps {
  onClose: () => void;
  chapters: readonly DynastyEpilogueChapter[];
  clubName: string;
  managerAvatar?: ManagerAvatarConfig | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
}

/**
 * v11.3.0 Cinematic 3-Season Dynasty Epilogue (4~5 acts). Mount only while open.
 */
export function DynastyEpilogueModal({
  onClose,
  chapters,
  clubName,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor,
}: DynastyEpilogueModalProps) {
  useBodyScrollLock(true);
  const [index, setIndex] = useState(0);
  const total = chapters.length;
  const safeIndex = Math.min(index, Math.max(0, total - 1));
  const chapter = chapters[safeIndex];
  const isLast = safeIndex >= total - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setIndex((i) => Math.min(total - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, total]);

  if (!chapter) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${clubName} 왕조 에필로그`}
        className="modal-panel relative flex w-full max-w-xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#0d131c] shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: epilogue label + chapter indicator */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0e141d] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-300">
              <Clapperboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-black tracking-wider text-amber-300 uppercase whitespace-nowrap">
                DYNASTY EPILOGUE · {safeIndex + 1}/{total}
              </div>
              <div className="text-xs sm:text-sm font-black text-white truncate">
                {clubName}의 3년
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1" aria-label="챕터">
              {chapters.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    i === safeIndex
                      ? 'w-5 bg-amber-400'
                      : i < safeIndex
                        ? 'w-2.5 bg-amber-400/45 hover:bg-amber-300/70'
                        : 'w-2.5 bg-slate-700 hover:bg-slate-500'
                  }`}
                  aria-label={`${i + 1}막`}
                  aria-current={i === safeIndex ? 'step' : undefined}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y break-keep">
          <div className="border-b border-slate-800 bg-[#090d13]">
            <PixelDynastyEpilogueSvg
              key={chapter.id}
              sceneId={chapter.sceneId}
              managerAvatar={managerAvatar}
              clubPrimaryColor={clubPrimaryColor}
              clubSecondaryColor={clubSecondaryColor}
              trophyVariants={chapter.scene.trophyVariants}
              trophyCount={chapter.scene.trophyCount}
              rivalColor={chapter.scene.rivalColor}
              seasonTrophyCounts={chapter.scene.seasonTrophyCounts}
            />
          </div>
          <div className="p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-black tracking-wider text-amber-300/90 uppercase whitespace-nowrap truncate">
                {chapter.kicker}
              </div>
              <h2 className="text-base sm:text-lg font-black text-white leading-snug">
                {chapter.title}
              </h2>
              <p className="min-h-[3.7rem] sm:min-h-[2.6rem] text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                {chapter.caption}
              </p>
            </div>
            <div
              className={`grid gap-2 text-center tabular-nums ${
                chapter.chips.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {chapter.chips.map((chip) => (
                <div
                  key={`${chip.label}-${chip.value}`}
                  className={`min-w-0 rounded-xl border px-2 py-2 ${CHIP_TONE[chip.tone].box}`}
                >
                  <div className="text-[10px] font-bold text-slate-400 whitespace-nowrap truncate">
                    {chip.label}
                  </div>
                  <div
                    className={`mt-0.5 text-xs sm:text-sm font-black whitespace-nowrap truncate ${CHIP_TONE[chip.tone].value}`}
                  >
                    {chip.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer navigation */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#0e141d] px-3.5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
          >
            에필로그 건너뛰기
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="inline-flex items-center gap-0.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-default"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              이전
            </button>
            <button
              type="button"
              onClick={() => (isLast ? onClose() : setIndex(safeIndex + 1))}
              className="inline-flex items-center gap-0.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              {isLast ? '에필로그 닫기' : '다음'}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
