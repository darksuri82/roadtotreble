import { ArrowLeft, ArrowRight, FastForward, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useSwipeAndArrowKeys } from '../../hooks/useTabSwipeAndKeys';
import type { StoryScenarioMeta } from '../../types/storyMode';
import { JerseySvg } from '../common/JerseySvg';
import { StoryPixelSceneSvg } from './StoryPixelSceneSvg';

interface StoryIntroModalProps {
  meta: StoryScenarioMeta;
  onProceed: () => void;
  onClose?: () => void;
  proceedLabel?: string;
}

export function StoryIntroModal({
  meta,
  onProceed,
  onClose,
  proceedLabel = '전술실로',
}: StoryIntroModalProps) {
  useBodyScrollLock(true);
  const slides = meta.introSlides;
  const [slideIdx, setSlideIdx] = useState(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const current = slides[slideIdx] ?? slides[0];
  const isFirst = slideIdx === 0;
  const isLast = slideIdx >= slides.length - 1;

  const goPrev = useCallback(() => {
    setSlideIdx((i) => Math.max(0, i - 1));
  }, []);
  const goNext = useCallback(() => {
    setSlideIdx((i) => Math.min(Math.max(0, slides.length - 1), i + 1));
  }, [slides.length]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [slideIdx]);

  const swipeHandlers = useSwipeAndArrowKeys({
    isModal: true,
    containerRef: panelRef,
    onPrev: goPrev,
    onNext: goNext,
    onEscape: onClose,
  });

  if (!current) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.clubName} 스토리 프롤로그`}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        className="modal-panel modal-panel--gold flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <div className="modal-header shrink-0 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0">
              <JerseySvg
                primaryColor={meta.clubProfile.primaryColor}
                secondaryColor={meta.clubProfile.secondaryColor}
                pattern={meta.clubProfile.pattern}
                label={meta.clubShortName}
                size={24}
              />
            </div>
            <div className="min-w-0">
              <div className="hud-eyebrow mb-0.5 pl-2.5 font-mono text-amber-300/80">
                <span className="whitespace-nowrap">{meta.seasonLabel} STORY</span>
              </div>
              <h2 className="modal-title modal-title--gold break-keep leading-tight text-[13px] sm:text-[15px]">
                {meta.clubName} 《{meta.title}》
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onProceed}
              className="btn-ghost h-9 gap-1 px-2.5 text-[11px] text-slate-300 hover:text-white"
            >
              <FastForward className="h-3 w-3" />
              건너뛰기
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="modal-close"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Interactive Chapter Tabs */}
        <div className="flex shrink-0 items-center gap-1.5 border-b border-line px-4 py-2 sm:px-5 overflow-x-auto">
          {slides.map((slide, idx) => {
            const active = idx === slideIdx;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-[11px] font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-400/60 bg-amber-500/12 text-amber-200'
                    : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                }`}
              >
                {/* v12.72.0: "01 01막" 중복 표기 → "1막" */}
                <span className="tabular-nums">
                  {Number.parseInt(slide.chapterLabel.replace('CHAPTER ', ''), 10) || idx + 1}막
                </span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollRef}
          data-swipe-body
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4"
        >
          {/* Pixel Art Scene Frame */}
          <div className="overflow-hidden rounded-md border border-line-strong bg-canvas p-1">
            <StoryPixelSceneSvg
              backdrop={current.backdrop}
              homeGround={current.neutralVenue ? 'neutral' : slides[0].backdrop}
              characters={current.characters}
              clubPrimary={meta.clubProfile.primaryColor}
              clubSecondary={meta.clubProfile.secondaryColor}
              managerAvatar={meta.managerAvatar}
              trophy={current.trophy}
            />
          </div>

          {/* Literary Narrative Block */}
          <div className="space-y-2.5">
            <div className="hud-eyebrow whitespace-normal break-keep leading-snug font-mono text-amber-300/80">
              {current.eraTag}
            </div>

            <h3
              className="text-base sm:text-lg font-extrabold text-white leading-snug"
              style={{ wordBreak: 'keep-all' }}
            >
              {current.title}
            </h3>

            <p
              className="text-xs sm:text-[13.5px] leading-relaxed text-slate-300"
              style={{ wordBreak: 'keep-all' }}
            >
              {current.narrative}
            </p>

            {current.quote && (
              <blockquote
                className="border-l-2 border-amber-400/50 py-0.5 pl-3 text-[11.5px] sm:text-xs italic leading-relaxed text-amber-100/90"
                style={{ wordBreak: 'keep-all' }}
              >
                {current.quote}
                {/* A credit after the closing quote mark (” — 이름, 연도) means a real quotation. Every other line is written for the story and says so. */}
                {!/”\s*—\s/.test(current.quote) && (
                  <span className="mt-0.5 block text-[11px] not-italic font-semibold text-slate-500">
                    각색 대사
                  </span>
                )}
              </blockquote>
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="modal-footer shrink-0 justify-between sm:px-5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="btn-ghost min-h-9 gap-1 px-3 py-2 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            이전
          </button>

          <div className="flex items-center gap-1.5">
            {slides.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-colors duration-150 ${
                  idx === slideIdx
                    ? 'w-5 bg-amber-400'
                    : 'w-1.5 bg-hover'
                }`}
              />
            ))}
          </div>

          {!isLast ? (
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
              className="btn-ghost min-h-9 border-amber-400/50 bg-raised hover:bg-hover px-4 py-2 text-xs text-amber-200"
            >
              다음 장면
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              id="story-intro-proceed-btn"
              type="button"
              onClick={onProceed}
              className="btn-primary min-h-9 px-4 py-2 text-xs sm:text-sm"
            >
              <span>{proceedLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
