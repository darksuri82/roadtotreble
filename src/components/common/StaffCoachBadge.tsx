import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  evaluateStaffCoachEffect,
  getStaffCoachById,
} from '../../engine/staffCoachEngine';
import type { StaffCoachId } from '../../types/game';
import type { TacticId } from '../../types/league';
import { PixelManagerAvatar } from './PixelManagerAvatar';

interface StaffCoachBadgeProps {
  coachId: StaffCoachId | null | undefined;
  activeTactic?: TacticId;
  compact?: boolean;
}

export function StaffCoachBadge({
  coachId,
  activeTactic,
  compact = false,
}: StaffCoachBadgeProps) {
  const [open, setOpen] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const clamp = () => {
      const el = popoverRef.current;
      if (!el) return;
      const prev = el.style.transform;
      el.style.transform = '';
      const rect = el.getBoundingClientRect();
      el.style.transform = prev;
      const margin = 12;
      let delta = 0;
      if (rect.left < margin) delta = margin - rect.left;
      else if (rect.right > window.innerWidth - margin) {
        delta = window.innerWidth - margin - rect.right;
      }
      setShiftX(Math.round(delta));
    };
    clamp();
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, [open]);

  const coach = getStaffCoachById(coachId);
  if (!coach) return null;

  const effect = evaluateStaffCoachEffect(coach.id, activeTactic);
  const isTacticActive = coach.category !== 'tactic' || effect.isActiveNow;

  return (
    <div ref={rootRef} className="relative inline-flex max-w-full">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShiftX(0);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`${coach.name} 수석 코치 효과 보기`}
        className={`inline-flex items-center gap-2 rounded-lg border text-left transition-colors cursor-pointer touch-manipulation ${
          isTacticActive
            ? 'border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-400/55'
            : 'border-white/10 bg-[#111822] hover:border-slate-600'
        } ${compact ? 'px-2 py-1' : 'px-2.5 py-1.5'}`}
        title={`${coach.name} (${coach.roleTitle}) · ${coach.effectSummary}`}
      >
        <div className="flex h-6 w-5 shrink-0 items-center justify-center rounded bg-[#090d13] overflow-hidden border border-white/10">
          <PixelManagerAvatar
            avatar={coach.avatar}
            clubPrimaryColor={coach.clubPrimaryColor}
            clubSecondaryColor={coach.clubSecondaryColor}
            size={18}
            pose="default"
          />
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold text-white whitespace-nowrap truncate max-w-[7.5rem]">
            {coach.name}
          </span>
          <span
            className={`text-[10px] font-bold whitespace-nowrap ${
              isTacticActive ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            {isTacticActive ? coach.shortBadge : '전술 미적용'}
          </span>
        </div>
      </button>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`${coach.name} 수석 코치 상세`}
          onClick={(e) => e.stopPropagation()}
          style={shiftX !== 0 ? { transform: `translateX(${shiftX}px)` } : undefined}
          className="absolute left-0 top-full z-[70] mt-1.5 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-slate-700/90 bg-[#0b111b] p-3 text-left shadow-2xl break-keep space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                {coach.name}
              </div>
              <div className="text-[10px] font-semibold text-emerald-300/90">
                {coach.roleTitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1.5 -mr-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
              aria-label="닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">
            {coach.effectSummary}
          </p>
          {!isTacticActive && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
              현재 선택한 전술에서는 전술 특화 보너스가 비활성 상태입니다.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
