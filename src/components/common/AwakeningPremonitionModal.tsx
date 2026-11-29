import { Flame, Sparkles, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { AwakeningPremonitionAlertItem } from '../../types/game';

interface AwakeningPremonitionModalProps {
  alert: AwakeningPremonitionAlertItem;
  onDismiss: () => void;
}

const COMP_LABELS = {
  league: '리그',
  cup: '자국 컵',
  ucl: 'UCL',
} as const;

export function AwakeningPremonitionModal({
  alert,
  onDismiss,
}: AwakeningPremonitionModalProps) {
  useBodyScrollLock(true);

  return (
    <div className="modal-backdrop fixed inset-0 z-[73] flex items-center justify-center bg-slate-950/82 p-3 sm:p-4">
      <div className="modal-panel flex w-full max-w-sm max-h-[90dvh] flex-col rounded-2xl border border-amber-400/45 bg-[#101219] shadow-[0_0_36px_-10px_rgba(245,158,11,0.42)] overflow-hidden">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-400/20 bg-gradient-to-r from-[#22190f] via-[#15131c] to-[#111520] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap">
                  집중 육성 · 잠재력 꿈틀
                </span>
                <span className="text-[10.5px] font-semibold text-slate-400 whitespace-nowrap">
                  {COMP_LABELS[alert.competition]} {alert.round}R
                </span>
              </div>
              <h3 className="text-sm font-black text-white truncate mt-0.5">
                {alert.playerName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3">
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/8 px-3.5 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-black text-amber-100 break-keep">
                {alert.playerName}의 잠재력이 꿈틀대고 있습니다
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300">
                <span className="rounded bg-slate-800 px-1.5 py-px text-[10px] font-bold text-slate-200">
                  {alert.mainPosition}
                </span>
                <span className="tabular-nums font-semibold text-slate-200">
                  OVR {alert.ovr}
                </span>
                <span className="text-slate-500">·</span>
                <span className="font-bold text-rose-300 tabular-nums whitespace-nowrap">
                  예상 {alert.expectedGainText}
                </span>
              </div>
            </div>
            <Flame className="w-5 h-5 text-amber-300 shrink-0 animate-pulse" />
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0b0e15] px-3 py-2 text-[11.5px] font-semibold text-slate-200 break-keep">
            {alert.hintText}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end border-t border-slate-800/80 bg-[#0b0d13] px-4 py-2.5">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition whitespace-nowrap cursor-pointer"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
