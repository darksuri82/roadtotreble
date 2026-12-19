import { AlertTriangle, CheckCircle2, Crosshair, Flame, Megaphone, Sparkles, Target, TrendingUp } from 'lucide-react';
import { INTERVENTION_WINDOW_MIN } from '../../engine/interventionImpactEngine';
import type { PostMatchTacticsGrowthReport } from '../../types/tactics';
import { FOCAL_MODE_OPTIONS, ROLE_CHIP_SHORT_LABELS } from './playerTacticsUiMeta';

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
    (report.turningPoints?.length ?? 0) > 0 ||
    (report.interventionImpacts?.length ?? 0) > 0 ||
    Boolean(report.tacticTrace);
  if (!hasContent) return null;
  const turningPoints = report.turningPoints ?? [];
  const impacts = report.interventionImpacts ?? [];
  const trace = report.tacticTrace ?? null;
  const traceMode = trace ? FOCAL_MODE_OPTIONS.find((m) => m.id === trace.mode)?.shortLabel ?? '' : '';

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
      {report.resonanceSummary && (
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
      )}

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

      {/* v12.82.0 what the 2D pitch showed of my attacking focal point */}
      {trace && (
        <div
          id="post-match-tactic-trace"
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-line pt-1.5 text-[10.5px]"
        >
          <span
            className="inline-flex items-center gap-1 font-extrabold text-slate-300 whitespace-nowrap"
            title="2D로 본 구간 기준 · 필드 플레이어 1명 평균 터치 약 10%"
          >
            <Target className="w-3 h-3 shrink-0" />
            내 전술 흔적
          </span>
          <span className="min-w-0 truncate font-bold text-slate-200">
            중심축 {trace.playerName} · {traceMode}
          </span>
          <span className="flex shrink-0 items-center gap-x-2 tabular-nums text-slate-400 whitespace-nowrap">
            <span>
              터치 <span className="font-bold text-sky-200">{trace.touchSharePct}%</span>
            </span>
            {trace.mode === 'playmaking' ? (
              <span>
                패스 <span className="font-bold text-slate-200">{trace.passes}</span>
              </span>
            ) : (
              <span>
                슈팅 <span className="font-bold text-slate-200">{trace.shots}</span>
                {trace.teamShots > 0 ? `/${trace.teamShots}` : ''}
              </span>
            )}
            {trace.mode === 'iso_crack' && (
              <span>
                돌파 <span className="font-bold text-slate-200">{trace.takeOns}</span>
              </span>
            )}
          </span>
        </div>
      )}

      {/* v12.78 touchline moments (v12.79 at the foot of the card, with xG and the joker) */}
      {impacts.length > 0 && (
        <div id="post-match-intervention-impacts" className="space-y-1 border-t border-line pt-1.5">
          <span
            className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-slate-300 whitespace-nowrap"
            title={`개입 전후 ${INTERVENTION_WINDOW_MIN}분 비교(우리:상대)`}
          >
            <Megaphone className="w-3 h-3 shrink-0" />
            터치라인 작전 성과
          </span>
          {impacts.map((it) => {
            const tone =
              it.swing >= 0.5 ? 'text-emerald-300' : it.swing <= -0.5 ? 'text-rose-300' : 'text-slate-200';
            const goalsAfter = it.goalsForAfter + it.goalsAgainstAfter;
            const hasXg = it.xgForAfter !== undefined && it.xgForBefore !== undefined;
            const joker = it.joker && it.joker.goals + it.joker.assists > 0 ? it.joker : null;
            return (
              <div key={`iv-${it.minute}`} className="min-w-0 rounded-md bg-panel px-2 py-1">
                <div className="flex min-w-0 items-center gap-1.5 text-[10.5px]">
                  <span className="w-7 shrink-0 font-bold tabular-nums text-slate-400">{it.minute}'</span>
                  <span className="min-w-0 flex-1 truncate font-bold text-slate-200">{it.labels.join(' · ')}</span>
                  {joker && (
                    <span className="shrink-0 whitespace-nowrap rounded border border-amber-400/40 bg-amber-500/10 px-1 text-[9.5px] font-bold text-amber-200 tabular-nums">
                      조커 {joker.goals > 0 ? `${joker.goals}골` : ''}
                      {joker.goals > 0 && joker.assists > 0 ? ' ' : ''}
                      {joker.assists > 0 ? `${joker.assists}도움` : ''}
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 pl-[34px] text-[10px] tabular-nums text-slate-500">
                  <span className="whitespace-nowrap">
                    찬스 {it.chancesForBefore}:{it.chancesAgainstBefore}
                    <span className="mx-0.5">→</span>
                    <span className={`font-bold ${tone}`}>
                      {it.chancesForAfter}:{it.chancesAgainstAfter}
                    </span>
                  </span>
                  {hasXg && (
                    <span className="whitespace-nowrap">
                      xG {(it.xgForBefore ?? 0).toFixed(1)}:{(it.xgAgainstBefore ?? 0).toFixed(1)}
                      <span className="mx-0.5">→</span>
                      <span className={`font-bold ${tone}`}>
                        {(it.xgForAfter ?? 0).toFixed(1)}:{(it.xgAgainstAfter ?? 0).toFixed(1)}
                      </span>
                    </span>
                  )}
                  {goalsAfter > 0 && (
                    <span className="whitespace-nowrap font-bold text-slate-300">
                      골 {it.goalsForAfter}:{it.goalsAgainstAfter}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
