import { BookOpen, HelpCircle, X } from 'lucide-react';
import { useState } from 'react';
import type {
  TacticalZoneId,
  UnifiedTacticalMatchup,
} from '../../engine/unifiedTacticsEngine';
import { openSystemGuide } from '../guide/guideNavigation';

interface UnifiedTacticsStripProps {
  matchup: UnifiedTacticalMatchup;
  isHalftime?: boolean;
}

const ZONE_ROLE_DESC: Record<TacticalZoneId, string> = {
  midfield: '점유율·중앙 전개',
  flanks: '크로스·측면 침투',
  transition: '역습·뒷공간',
  box: '문전 결정력·공중볼',
  pressing: '전방 압박·탈압박',
};

export function UnifiedTacticsStrip({
  matchup,
  isHalftime = false,
}: UnifiedTacticsStripProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const p = matchup.myProfile;

  const fitBadgeCls =
    p.tacticalFit >= 84
      ? 'bg-emerald-500/20 text-emerald-300'
      : p.tacticalFit >= 72
        ? 'bg-sky-500/15 text-sky-300'
        : 'bg-rose-500/20 text-rose-300';

  return (
    <div className="space-y-1.5">
      {/* Minimal 1-Line Unified Tactical Zone Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums ${fitBadgeCls}`}
            title={`전술 완성도 ${p.tacticalFit}% (구조 ${p.structureFit} · 선수 ${p.personnelFit} · 감독 ${p.managerFit})`}
          >
            완성도 {p.tacticalFit}%
          </span>
          <button
            type="button"
            onClick={() => setHelpOpen((prev) => !prev)}
            aria-label="전술 지표 안내 열기"
            aria-expanded={helpOpen}
            title="완성도와 구역 우열 안내"
            className={`hit-40 inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors cursor-pointer touch-manipulation ${
              helpOpen
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'border-line-strong bg-panel text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {matchup.zones.map((z) => {
            const cls =
              z.status === 'up'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : z.status === 'down'
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  : 'border-line-strong bg-raised/50 text-slate-400';
            const arrow = z.status === 'up' ? '▲' : z.status === 'down' ? '▼' : '▬';
            return (
              <span
                key={z.id}
                title={`${z.label} (${ZONE_ROLE_DESC[z.id]}): ${z.detail}`}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${cls}`}
              >
                <span>{z.shortLabel}</span>
                <span className="text-[10px]">{arrow}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Compact On-Demand ? Explanation Panel (Zero clutter when closed) */}
      {helpOpen && (
        <div className="rounded-lg border border-line-strong bg-panel px-3 py-2.5 text-[11px] text-slate-300 space-y-2 break-keep">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-slate-100 text-[11px]">
              전술 완성도와 구역 우열
            </span>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              aria-label="안내 닫기"
              className="modal-close -mr-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1 text-[10px] leading-relaxed text-slate-400">
            <div>
              <span className="font-bold text-emerald-300">
                완성도 {p.tacticalFit}%
              </span>{' '}
              <span className="text-slate-500 tabular-nums">
                (구조 {p.structureFit} · 선수 {p.personnelFit} · 감독 {p.managerFit})
              </span>{' '}
              지금 포메이션과 선발로 이 전술을 얼마나 잘 해내는지 보여 줍니다. 비중은 포메이션 35%,
              선발 45%, 감독 궁합 20%입니다. 전술 버튼 아래 숫자는 그 전술을 골랐을 때의 완성도입니다.
            </div>
            <div className="pt-1 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
              {matchup.zones.map((z) => {
                const arrow =
                  z.status === 'up' ? '▲' : z.status === 'down' ? '▼' : '▬';
                const statusColor =
                  z.status === 'up'
                    ? 'text-emerald-300'
                    : z.status === 'down'
                      ? 'text-rose-300'
                      : 'text-slate-400';
                return (
                  <div
                    key={`help-${z.id}`}
                    className="text-[11px]"
                  >
                    <span className="block">
                      <span className={`font-extrabold ${statusColor}`}>
                        {z.shortLabel} {arrow}
                      </span>{' '}
                      <span className="text-slate-400">
                        {ZONE_ROLE_DESC[z.id]}
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-x-2.5 text-slate-400 tabular-nums">
                      {z.detail.split(' · ').map((part) => (
                        <span key={part} className="whitespace-nowrap">
                          {part}
                        </span>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
            {isHalftime && (
              <div className="pt-1 border-t border-line text-[10px] text-amber-300/90">
                전반 기준 예상입니다. 후반에는 상대가 전술을 바꿀 수 있습니다.
              </div>
            )}
            <div className="pt-1.5 border-t border-line flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen(false);
                  openSystemGuide('tactics');
                }}
                className="btn-ghost min-h-8 px-2.5 py-1 text-[10px]"
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                가이드북에서 보기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
