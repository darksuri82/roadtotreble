import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DynastyEpilogueChapter,
  DynastyEpilogueChipTone,
} from '../../engine/dynastyEpilogueEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useSwipeAndArrowKeys } from '../../hooks/useTabSwipeAndKeys';
import type { ManagerAvatarConfig } from '../../types/game';
import { keepScoreTogether } from '../../utils/numberFormat';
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

const CHIP_TONE: Record<DynastyEpilogueChipTone, { value: string }> = {
  gold: { value: 'text-amber-300' },
  emerald: { value: 'text-emerald-300' },
  ember: { value: 'text-orange-300' },
  sky: { value: 'text-sky-300' },
  slate: { value: 'text-slate-100' },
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
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const total = chapters.length;
  const safeIndex = Math.min(index, Math.max(0, total - 1));
  const chapter = chapters[safeIndex];
  const isLast = safeIndex >= total - 1;

  const goPrev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);
  const goNext = useCallback(() => {
    setIndex((i) => Math.min(Math.max(0, total - 1), i + 1));
  }, [total]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [safeIndex]);

  const swipeHandlers = useSwipeAndArrowKeys({
    isModal: true,
    containerRef: panelRef,
    onPrev: goPrev,
    onNext: goNext,
    onEscape: onClose,
  });

  if (!chapter) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        role="dialog"
        aria-modal="true"
        aria-label={`${clubName} 왕조 에필로그`}
        className="modal-panel modal-panel--ceremony modal-panel--gold relative flex w-full max-w-xl max-h-[90dvh] flex-col overflow-hidden border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: epilogue label + chapter indicator */}
        <div className="modal-header shrink-0">
          <div className="min-w-0">
            <div className="modal-title modal-title--gold">
              {clubName}의 3년
            </div>
            <div className="mt-0.5 pl-2.5 text-[10.5px] font-semibold text-amber-300/75 tabular-nums">
              에필로그 {safeIndex + 1}/{total}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex items-center" aria-label="챕터">
              {chapters.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className="group flex h-9 cursor-pointer items-center justify-center px-1"
                  aria-label={`${i + 1}막`}
                  aria-current={i === safeIndex ? 'step' : undefined}
                >
                  <span
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                      i === safeIndex
                        ? 'w-5 bg-amber-400'
                        : i < safeIndex
                          ? 'w-2.5 bg-amber-400/45 group-hover:bg-amber-300/70'
                          : 'w-2.5 bg-hover group-hover:bg-slate-500'
                    }`}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="modal-close"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          ref={scrollRef}
          data-swipe-body
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y break-keep"
        >
          {/* 560px wide on PC: one unit of the picture is one pixel */}
          <div className="mx-4 mt-4 overflow-hidden rounded-md border border-line-strong bg-canvas sm:mx-1.5 sm:mt-1.5">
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
              cast={chapter.scene.cast}
              rivalSecondary={chapter.scene.rivalSecondary}
              away={chapter.scene.away}
              mood={chapter.scene.mood}
              dry={chapter.scene.dry}
              overtime={chapter.scene.overtime}
            />
          </div>
          <div key={chapter.id} className="stagger-in p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="truncate text-[10.5px] font-semibold text-amber-300/80">
                {chapter.kicker}
              </div>
              <h2 className="text-base sm:text-lg font-black text-white leading-snug break-keep">
                {keepScoreTogether(chapter.title)}
              </h2>
              <p className="min-h-[3.7rem] sm:min-h-[2.6rem] text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                {keepScoreTogether(chapter.caption)}
              </p>
            </div>
            <div
              className={`grid divide-x divide-line overflow-hidden rounded-md border border-line bg-canvas text-center tabular-nums ${
                chapter.chips.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {chapter.chips.map((chip) => (
                <div
                  key={`${chip.label}-${chip.value}`}
                  className="flex min-w-0 flex-col justify-between px-2 py-2"
                >
                  <div className="text-[10px] font-bold leading-tight text-slate-500 break-keep">
                    {chip.label}
                  </div>
                  <div
                    className={`mt-0.5 text-xs sm:text-sm font-black break-keep ${CHIP_TONE[chip.tone].value}`}
                  >
                    {keepScoreTogether(chip.value)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer navigation */}
        <div className="modal-footer shrink-0 justify-between">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-9 items-center text-[11px] font-bold text-slate-400 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
          >
            건너뛰기
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="btn-ghost min-h-9 gap-0.5 px-3 py-2 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              이전
            </button>
            <button
              type="button"
              onClick={() => (isLast ? onClose() : setIndex(safeIndex + 1))}
              className="inline-flex min-h-9 items-center gap-0.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              {isLast ? '닫기' : '다음'}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
