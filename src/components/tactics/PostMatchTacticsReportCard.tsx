import { AlertTriangle, CheckCircle2, Crosshair, Flame, Sparkles, TrendingUp } from 'lucide-react';
import type { PostMatchTacticsGrowthReport } from '../../types/tactics';
import { ROLE_CHIP_SHORT_LABELS } from './playerTacticsUiMeta';

interface PostMatchTacticsReportCardProps {
  report: PostMatchTacticsGrowthReport | null | undefined;
  compact?: boolean;
}

/**
 * Compact 3~4 line post-match tactical resonance & role-growth summary card
 * shown in Match Result Summary Modals, MatchReportPanel, and MatchDetailModal.
 */
export function PostMatchTacticsReportCard({
  report,
  compact = false,
}: PostMatchTacticsReportCardProps) {
  if (!report) return null;

  const hasContent =
    Boolean(report.resonanceSummary) ||
    report.statGains.length > 0 ||
    report.pressureEvents.length > 0 ||
    report.playstyleUnlocks.length > 0 ||
    (report.turningPoints?.length ?? 0) > 0;
  if (!hasContent) return null;
  const turningPoints = report.turningPoints ?? [];

  const toneCls =
    report.resonanceTone === 'resonance'
      ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200'
      : report.resonanceTone === 'dissonance'
        ? 'border-rose-500/40 bg-rose-950/25 text-rose-200'
        : 'border-line bg-canvas text-slate-300';

  const xgSign =
    report.resonanceXgDelta > 0
      ? `+${report.resonanceXgDelta.toFixed(2)} xG`
      : report.resonanceXgDelta < 0
        ? `${report.resonanceXgDelta.toFixed(2)} xG`
        : null;

  return (
    <div
      className={`rounded-lg border border-line bg-canvas ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2'
      } text-[11px] break-keep`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold text-slate-200 whitespace-nowrap">
          전술 역할 &amp; 육성 리포트
        </span>
        {xgSign && (
          <span
            className={`rounded border px-1.5 py-px font-mono text-[9.5px] font-bold tabular-nums whitespace-nowrap ${
              report.resonanceXgDelta > 0
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
            }`}
          >
            전술 공명 {xgSign}
          </span>
        )}
      </div>

      {/* Line 1: Tactic × Formation × Role Resonance / Dissonance summary */}
      <div
        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-bold ${toneCls}`}
      >
        {report.resonanceTone === 'resonance' ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
        ) : report.resonanceTone === 'dissonance' ? (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
        ) : null}
        <span className="min-w-0 truncate">{report.resonanceSummary}</span>
      </div>

      {/* v12.41: role counter turning points vs the opposing manager's roles */}
      {turningPoints.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className="inline-flex items-center gap-1 font-extrabold text-slate-300 whitespace-nowrap">
            <Crosshair className="w-3 h-3 shrink-0" />
            전술 승부처
          </span>
          {turningPoints.map((tp, idx) => {
            const hit = tp.kind === 'counter_hit';
            return (
              <span
                key={`${tp.playerId}-${tp.kind}-${idx}`}
                className={`rounded border px-1.5 py-px font-bold whitespace-nowrap ${
                  hit
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-500/12 text-rose-100'
                }`}
              >
                <span className={hit ? 'text-emerald-300' : 'text-rose-300'}>
                  {hit ? '카운터 적중' : '상성 고전'}
                </span>{' '}
                {tp.playerName} {ROLE_CHIP_SHORT_LABELS[tp.roleId]}
                {tp.oppPlayerName ? ` vs ${tp.oppPlayerName} ${ROLE_CHIP_SHORT_LABELS[tp.oppRoleId]}` : ''}
              </span>
            );
          })}
        </div>
      )}

      {/* Line 2: Sub-attribute gains (role-specialized) */}
      {report.statGains.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className="inline-flex items-center gap-1 font-extrabold text-sky-300 whitespace-nowrap">
            <TrendingUp className="w-3 h-3 shrink-0" />
            역할 성장
          </span>
          {report.statGains.slice(0, 3).map((g, idx) => (
            <span
              key={`${g.playerId}-${g.statKey}-${idx}`}
              className="rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-px font-bold text-sky-100 tabular-nums whitespace-nowrap"
            >
              {g.playerName} {g.statLabel} {g.before}→{g.after}
              {g.ovrAfter !== undefined && g.ovrBefore !== undefined
                ? ` · OVR ${g.ovrBefore}→${g.ovrAfter}`
                : ''}
            </span>
          ))}
        </div>
      )}

      {/* Line 3: High-pressure big-match breakthroughs or strain */}
      {report.pressureEvents.length > 0 && (
        <div className="space-y-1">
          {report.pressureEvents.slice(0, 2).map((pe, idx) => (
            <div
              key={`${pe.playerId}-${pe.outcome}-${idx}`}
              className={`flex items-center gap-1.5 text-[10.5px] font-semibold ${
                pe.outcome === 'breakthrough' ? 'text-amber-200' : 'text-rose-300'
              }`}
            >
              <Flame className="w-3 h-3 shrink-0" />
              <span className="min-w-0 truncate">{pe.summary}</span>
            </div>
          ))}
        </div>
      )}

      {/* Line 4: Performance-gated permanent playstyle unlock */}
      {report.playstyleUnlocks.length > 0 && (
        <div className="space-y-1">
          {report.playstyleUnlocks.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-500/12 px-2 py-1 text-[10.5px] font-extrabold text-amber-100"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span className="min-w-0 truncate">{u.headline}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
