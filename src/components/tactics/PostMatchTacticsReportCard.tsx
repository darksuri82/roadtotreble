import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Compass,
  Crosshair,
  Flame,
  Lock,
  Megaphone,
  Scale,
  ShieldOff,
  Sparkles,
  Target,
  TrendingUp,
  UserCog,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { INTERVENTION_WINDOW_MIN } from '../../engine/interventionImpactEngine';
import { narrateInterventionMoment } from '../../engine/touchlineNarrativeEngine';
import type { NarrativeLead, NarrativeTag } from '../../engine/touchlineNarrativeEngine';
import type { PostMatchTacticsGrowthReport } from '../../types/tactics';
import { FOCAL_MODE_OPTIONS, ROLE_CHIP_SHORT_LABELS } from './playerTacticsUiMeta';

/** v12.83 the call that leads a touchline headline */
const NARRATIVE_LEAD_ICON: Readonly<Record<NarrativeLead, LucideIcon>> = {
  all_out: Flame,
  park: Lock,
  balanced: Scale,
  mark: Target,
  mark_off: ShieldOff,
  sub: ArrowLeftRight,
  focus: Compass,
  focus_off: Compass,
  encourage: Megaphone,
  role: UserCog,
};

const NARRATIVE_TAG_CLS: Readonly<Record<NarrativeTag['tone'], string>> = {
  gain: 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200',
  cost: 'border-rose-400/25 bg-rose-500/10 text-rose-200',
  info: 'border-line bg-canvas text-slate-400',
};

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

      {/* v12.82.0 what the 2D pitch showed of my core axis (v12.84.0 the defensive one too) */}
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
          {trace.defense ? (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 tabular-nums text-slate-400">
              <span className="whitespace-nowrap">
                볼 탈취 <span className="font-bold text-sky-200">{trace.defense.regains}</span>
                {trace.defense.deepRegains > 0 && (
                  <span className="text-slate-500"> (위험지역 {trace.defense.deepRegains})</span>
                )}
              </span>
              {trace.mode === 'line_marshal' ? (
                <>
                  <span className="whitespace-nowrap">
                    라인 전진 <span className="font-bold text-slate-200">{trace.defense.trapSteps}</span>
                  </span>
                  <span className="whitespace-nowrap">
                    오프사이드 유도 <span className="font-bold text-slate-200">{trace.defense.oppOffsides}</span>
                  </span>
                </>
              ) : trace.defense.aceName ? (
                <span className="min-w-0 truncate">
                  {trace.defense.aceName} 슈팅 <span className="font-bold text-slate-200">{trace.defense.aceShots}</span>
                  {' · '}터치 <span className="font-bold text-slate-200">{trace.defense.aceTouchSharePct}%</span>
                </span>
              ) : null}
              <span className="whitespace-nowrap">
                상대 슈팅 <span className="font-bold text-slate-200">{trace.defense.oppShots}</span>
              </span>
            </span>
          ) : (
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
          )}
        </div>
      )}

      {/* v12.78 touchline moments (v12.79 at the foot of the card, with xG and the joker) */}
      {impacts.length > 0 && (
        <div id="post-match-intervention-impacts" className="space-y-1 border-t border-line pt-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-slate-300 whitespace-nowrap">
              <Megaphone className="w-3 h-3 shrink-0" />
              터치라인 작전 성과
            </span>
            {/* v12.88 the window is visible text, not a hover title touch screens never show */}
            <span className="text-[10px] font-semibold tabular-nums text-slate-500 whitespace-nowrap">
              전 {INTERVENTION_WINDOW_MIN}분 → 후 {INTERVENTION_WINDOW_MIN}분 · 우리:상대
            </span>
          </div>
          {impacts.map((it) => {
            const story = narrateInterventionMoment(it);
            const Icon = NARRATIVE_LEAD_ICON[story.lead];
            const toneCls =
              story.tone === 'good' ? 'text-emerald-200' : story.tone === 'bad' ? 'text-rose-200' : 'text-slate-100';
            const iconCls =
              story.tone === 'good'
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                : story.tone === 'bad'
                  ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                  : 'border-line bg-canvas text-slate-400';
            return (
              <div key={`iv-${it.minute}`} className="flex min-w-0 gap-2 rounded-md bg-panel px-2 py-1.5">
                <span
                  className={`mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${iconCls}`}
                  aria-hidden
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className={`text-[11.5px] font-bold leading-snug ${toneCls}`}>
                    {!story.minuteInHeadline && (
                      <span className="mr-1 font-mono text-[10px] font-bold tabular-nums text-slate-500">{it.minute}'</span>
                    )}
                    {story.headline}
                  </p>
                  <div className="flex min-w-0 flex-wrap gap-1">
                    {story.tags.map((t) => (
                      <span
                        key={t.text}
                        className={`inline-flex items-center rounded border px-1 py-px text-[9.5px] font-bold leading-[1.35] tabular-nums whitespace-nowrap ${NARRATIVE_TAG_CLS[t.tone]}`}
                      >
                        {t.text}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
