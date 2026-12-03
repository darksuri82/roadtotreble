import { Award, TrendingDown, TrendingUp, Trophy, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape, useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import type { MvpOddsSnapshot, TitleOddsSnapshot } from '../../types/game';
import {
  formatDecimal1,
  formatDecimal2,
  formatOddsMultiplier,
  formatOddsPct,
  round1,
} from '../../utils/numberFormat';

type OddsCategoryTab = 'title' | 'mvp';
type OddsDisplayMode = 'odds' | 'prob';

const CATEGORY_TABS: readonly OddsCategoryTab[] = ['title', 'mvp'];

const RIVAL_LINE_PALETTE = [
  '#38bdf8', // Sky
  '#a78bfa', // Violet
  '#fb7185', // Rose
  '#94a3b8', // Slate
  '#f472b6', // Pink
] as const;

export interface LiveOddsGraphPanelProps {
  titleHistory: readonly TitleOddsSnapshot[];
  mvpHistory: readonly MvpOddsSnapshot[];
  totalRounds: number;
  currentRound: number;
  userClubName: string;
  compact?: boolean;
  defaultCategory?: OddsCategoryTab;
  isModal?: boolean;
}

interface ChartSeries {
  id: string;
  label: string;
  subLabel: string;
  isUser: boolean;
  color: string;
  latestOdds: number;
  latestProbPct: number;
  deltaProbPct: number;
  deltaOdds: number;
  rankOrStatText: string;
  points: Array<{
    round: number;
    odds: number;
    probPct: number;
  }>;
}

/**
 * Lightweight, zero-dependency Broadcast SVG Line Chart for League Title Odds & League MVP Odds.
 * Designed with pure generic props so Phase 4 Multiplayer League can reuse it directly.
 */
export const LiveOddsGraphPanel = memo(function LiveOddsGraphPanel({
  titleHistory,
  mvpHistory,
  totalRounds,
  currentRound,
  userClubName,
  compact = false,
  defaultCategory = 'title',
  isModal = false,
}: LiveOddsGraphPanelProps) {
  const [category, setCategory] = useState<OddsCategoryTab>(defaultCategory);
  const [viewMode, setViewMode] = useState<OddsDisplayMode>('odds');
  const [selectedRound, setSelectedRound] = useState<number | null>(null);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: CATEGORY_TABS,
    activeTab: category,
    onChangeTab: (next) => {
      setCategory(next);
      setSelectedRound(null);
    },
    isModal,
  });

  const { rounds, seriesList, maxOddsScale } = useMemo(() => {
    if (category === 'title') {
      const snaps = titleHistory;
      if (snaps.length === 0) {
        return { rounds: [] as number[], seriesList: [] as ChartSeries[], maxOddsScale: 20 };
      }
      const latest = snaps[snaps.length - 1];
      const roundList = snaps.map((s) => s.round);
      let rivalColorIdx = 0;

      const built: ChartSeries[] = latest.entries.slice(0, 6).map((entry) => {
        const color = entry.isUser
          ? '#10b981'
          : RIVAL_LINE_PALETTE[rivalColorIdx++ % RIVAL_LINE_PALETTE.length];
        const pts: ChartSeries['points'] = [];
        for (const snap of snaps) {
          const found = snap.entries.find((e) => e.teamId === entry.teamId);
          if (found) {
            pts.push({
              round: snap.round,
              odds: found.decimalOdds,
              probPct: found.probabilityPct,
            });
          }
        }
        return {
          id: entry.teamId,
          label: entry.isUser ? userClubName || entry.teamName : entry.teamName,
          subLabel: `${entry.rank}위 · ${entry.points}점`,
          isUser: entry.isUser,
          color,
          latestOdds: entry.decimalOdds,
          latestProbPct: entry.probabilityPct,
          deltaProbPct: entry.deltaProbPct,
          deltaOdds: entry.deltaOdds,
          rankOrStatText: `${entry.rank}위 (${entry.points}pt)`,
          points: pts,
        };
      });

      const allOdds = built.flatMap((s) => s.points.map((p) => p.odds));
      const rawMax = allOdds.length > 0 ? Math.max(...allOdds) : 15;
      const cappedMax = Math.min(80, Math.max(8, Math.ceil(rawMax / 5) * 5));

      return { rounds: roundList, seriesList: built, maxOddsScale: cappedMax };
    }

    const snaps = mvpHistory;
    if (snaps.length === 0) {
      return { rounds: [] as number[], seriesList: [] as ChartSeries[], maxOddsScale: 20 };
    }
    const latest = snaps[snaps.length - 1];
    const roundList = snaps.map((s) => s.round);
    let rivalColorIdx = 0;

    const built: ChartSeries[] = latest.entries.slice(0, 6).map((entry) => {
      const color = entry.isUserPlayer
        ? '#f59e0b'
        : RIVAL_LINE_PALETTE[rivalColorIdx++ % RIVAL_LINE_PALETTE.length];
      const pts: ChartSeries['points'] = [];
      for (const snap of snaps) {
        const found = snap.entries.find((e) => e.playerId === entry.playerId);
        if (found) {
          pts.push({
            round: snap.round,
            odds: found.decimalOdds,
            probPct: found.probabilityPct,
          });
        }
      }
      const statStr =
        entry.avgRating > 0
          ? `평점 ${formatDecimal2(entry.avgRating)} · ${entry.goals}G ${entry.assists}A`
          : `${entry.teamShortName} · ${entry.position}`;
      return {
        id: entry.playerId,
        label: entry.playerName,
        subLabel: `${entry.teamShortName} · ${entry.position}`,
        isUser: entry.isUserPlayer,
        color,
        latestOdds: entry.decimalOdds,
        latestProbPct: entry.probabilityPct,
        deltaProbPct: entry.deltaProbPct,
        deltaOdds: entry.deltaOdds,
        rankOrStatText: statStr,
        points: pts,
      };
    });

    const allOdds = built.flatMap((s) => s.points.map((p) => p.odds));
    const rawMax = allOdds.length > 0 ? Math.max(...allOdds) : 20;
    const cappedMax = Math.min(80, Math.max(10, Math.ceil(rawMax / 5) * 5));

    return { rounds: roundList, seriesList: built, maxOddsScale: cappedMax };
  }, [category, titleHistory, mvpHistory, userClubName]);

  const activeRound =
    selectedRound !== null && rounds.includes(selectedRound)
      ? selectedRound
      : (rounds[rounds.length - 1] ?? currentRound);

  // SVG layout coordinates (memoized)
  const SVG_W = 620;
  const SVG_H = compact ? 190 : 224;
  const PAD_L = 44;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 28;
  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;

  const { xForRound, yForPoint, yTicks, xTicks } = useMemo(() => {
    const maxRoundAxis = Math.max(1, rounds[rounds.length - 1] ?? 1, currentRound);
    const xFn = (r: number) => {
      if (rounds.length <= 1) return PAD_L + plotW * 0.5;
      return PAD_L + (r / Math.max(1, maxRoundAxis)) * plotW;
    };

    const yFn = (odds: number, probPct: number) => {
      if (viewMode === 'prob') {
        const clamped = Math.min(100, Math.max(0, probPct));
        return PAD_T + (1 - clamped / 100) * plotH;
      }
      // Log-like compressed odds scale with favorite (1.01배) at TOP, underdog at BOTTOM
      const clamped = Math.min(maxOddsScale, Math.max(1.01, odds));
      const logMin = Math.log(1.01);
      const logMax = Math.log(maxOddsScale);
      const norm = (Math.log(clamped) - logMin) / Math.max(0.01, logMax - logMin);
      return PAD_T + norm * plotH;
    };

    const yTickValues =
      viewMode === 'prob'
        ? [
            { y: yFn(1.01, 100), label: '100%' },
            { y: yFn(1.01, 75), label: '75%' },
            { y: yFn(1.01, 50), label: '50%' },
            { y: yFn(1.01, 25), label: '25%' },
            { y: yFn(1.01, 0), label: '0%' },
          ]
        : [
            { y: yFn(1.2, 0), label: '1.2배' },
            { y: yFn(3.0, 0), label: '3배' },
            { y: yFn(8.0, 0), label: '8배' },
            { y: yFn(20.0, 0), label: '20배' },
            { y: yFn(maxOddsScale, 0), label: `${maxOddsScale}배` },
          ];

    const rawXTicks: number[] = [];
    if (rounds.length <= 1) {
      rawXTicks.push(rounds[0] ?? 0);
    } else {
      const step = maxRoundAxis <= 8 ? 2 : maxRoundAxis <= 20 ? 5 : 10;
      for (let r = 0; r <= maxRoundAxis; r += step) {
        rawXTicks.push(r);
      }
      if (rawXTicks[rawXTicks.length - 1] !== maxRoundAxis) {
        rawXTicks.push(maxRoundAxis);
      }
    }

    return {
      xForRound: xFn,
      yForPoint: yFn,
      yTicks: yTickValues,
      xTicks: rawXTicks,
    };
  }, [rounds, currentRound, viewMode, maxOddsScale, plotW, plotH]);

  // Tooltip breakdown for activeRound
  const activeRoundDetails = useMemo(() => {
    return seriesList
      .map((s) => {
        const pt = s.points.find((p) => p.round === activeRound);
        const prevIdx = s.points.findIndex((p) => p.round === activeRound) - 1;
        const prevPt = prevIdx >= 0 ? s.points[prevIdx] : null;
        return {
          series: s,
          point: pt ?? s.points[s.points.length - 1] ?? null,
          deltaProb: pt && prevPt ? round1(pt.probPct - prevPt.probPct) : 0,
        };
      })
      .filter((x) => x.point !== null)
      .sort((a, b) => (b.point?.probPct ?? 0) - (a.point?.probPct ?? 0));
  }, [seriesList, activeRound]);

  if (seriesList.length === 0) {
    return (
      <div className="empty-state rounded-lg border border-line bg-canvas py-8 px-4 text-xs">
        아직 집계된 배당 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div {...swipeHandlers} className="space-y-3 break-keep">
      {/* Top Controls: [우승 배당] ↔ [리그 MVP 배당] + [배당률(배) / 확률(%)] */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="배당 카테고리"
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'title'}
            onClick={() => {
              setCategory('title');
              setSelectedRound(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              category === 'title'
                ? 'border-emerald-400/40 bg-[#152436] text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            우승 배당
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === 'mvp'}
            onClick={() => {
              setCategory('mvp');
              setSelectedRound(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              category === 'mvp'
                ? 'border-amber-400/40 bg-[#211d14] text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            리그 MVP 배당
          </button>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas p-0.5 text-[10.5px] font-bold">
          <button
            type="button"
            onClick={() => setViewMode('odds')}
            className={`rounded px-2 py-1 whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'odds'
                ? 'bg-raised text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            배당률 (배)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('prob')}
            className={`rounded px-2 py-1 whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'prob'
                ? 'bg-raised text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            확률 (%)
          </button>
        </div>
      </div>

      {/* Broadcast SVG Line Chart Container */}
      <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 tabular-nums">
          <span className="font-bold text-slate-200">
            {category === 'title' ? '리그 우승 배당 추이' : '리그 MVP 배당 추이'} ·{' '}
            <span className="text-emerald-300">
              {activeRound === 0 ? '개막 전(0R)' : `${activeRound}R 기준`}
            </span>
          </span>
          <span className="text-[10px] text-slate-500 whitespace-nowrap">
            {viewMode === 'odds'
              ? '상단일수록 유력(낮은 배당) · 포인트 탭/호버'
              : '상단일수록 높은 확률 · 포인트 탭/호버'}
          </span>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label={
              category === 'title'
                ? '라운드별 리그 우승 배당 추이 그래프'
                : '라운드별 리그 MVP 배당 추이 그래프'
            }
          >
            {/* Horizontal grid lines & Y-axis labels */}
            {yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={PAD_L}
                  y1={tick.y}
                  x2={SVG_W - PAD_R}
                  y2={tick.y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeWidth="1"
                  strokeDasharray={idx === yTicks.length - 1 ? undefined : '3 3'}
                />
                <text
                  x={PAD_L - 6}
                  y={tick.y + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* X-axis round ticks */}
            {xTicks.map((r) => {
              const x = xForRound(r);
              return (
                <text
                  key={`xt-${r}`}
                  x={x}
                  y={SVG_H - 8}
                  textAnchor="middle"
                  fill={r === activeRound ? '#e2e8f0' : '#64748b'}
                  fontSize="9.5"
                  fontWeight={r === activeRound ? '800' : '600'}
                >
                  {r}R
                </text>
              );
            })}

            {/* Active Round Vertical Guide Line */}
            <line
              x1={xForRound(activeRound)}
              y1={PAD_T}
              x2={xForRound(activeRound)}
              y2={PAD_T + plotH}
              stroke="rgba(16,185,129,0.38)"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />

            {/* Contender Lines (render rivals first, then user line on top) */}
            {[...seriesList]
              .sort((a, b) => Number(a.isUser) - Number(b.isUser))
              .map((s) => {
                if (s.points.length === 0) return null;
                const d = s.points
                  .map((pt, i) => {
                    const x = xForRound(pt.round);
                    const y = yForPoint(pt.odds, pt.probPct);
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ');
                const activePt =
                  s.points.find((p) => p.round === activeRound) ??
                  s.points[s.points.length - 1];

                return (
                  <g key={s.id}>
                    {s.points.length > 1 && (
                      <path
                        d={d}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={s.isUser ? 2.8 : 1.55}
                        strokeOpacity={s.isUser ? 1 : 0.72}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    )}
                    {activePt && (
                      <circle
                        cx={xForRound(activePt.round)}
                        cy={yForPoint(activePt.odds, activePt.probPct)}
                        r={s.isUser ? 4.4 : 3.0}
                        fill={s.color}
                        stroke="#090d13"
                        strokeWidth="1.4"
                      />
                    )}
                  </g>
                );
              })}

            {/* Interactive full-height hit columns for hover / tap */}
            {rounds.map((r, idx) => {
              const cx = xForRound(r);
              const prevX = idx > 0 ? xForRound(rounds[idx - 1]) : PAD_L;
              const nextX =
                idx < rounds.length - 1
                  ? xForRound(rounds[idx + 1])
                  : SVG_W - PAD_R;
              const xStart = idx === 0 ? PAD_L : (prevX + cx) / 2;
              const xEnd = idx === rounds.length - 1 ? SVG_W - PAD_R : (cx + nextX) / 2;
              return (
                <rect
                  key={`hit-${r}`}
                  x={xStart}
                  y={PAD_T}
                  width={Math.max(8, xEnd - xStart)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedRound(r)}
                  onClick={() => setSelectedRound(r)}
                />
              );
            })}
          </svg>
        </div>

        {/* Non-Overlapping Mobile-Safe Selected Round Inspection Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 border-t border-line pt-2.5 tabular-nums">
          {activeRoundDetails.map(({ series, point, deltaProb }) => {
            if (!point) return null;
            const up = deltaProb > 0.05;
            const down = deltaProb < -0.05;
            return (
              <div
                key={series.id}
                className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 min-w-0 overflow-hidden ${
                  series.isUser
                    ? 'border-emerald-400/45 bg-emerald-500/[0.08]'
                    : 'border-line bg-panel'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: series.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[11px] font-extrabold text-white truncate">
                        {series.label}
                      </span>
                      {series.isUser && (
                        <span className="rounded bg-emerald-500/20 px-1 py-px text-[8.5px] font-black text-emerald-300 shrink-0 whitespace-nowrap">
                          MY
                        </span>
                      )}
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate">
                      {series.rankOrStatText}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="flex items-center justify-end gap-1">
                    <span className="font-display text-xs font-black text-white whitespace-nowrap">
                      {formatOddsMultiplier(point.odds)}
                    </span>
                    {up ? (
                      <span className="inline-flex items-center text-[9.5px] font-black text-emerald-300 whitespace-nowrap">
                        <TrendingUp className="w-2.5 h-2.5 mr-0.5" />▲
                      </span>
                    ) : down ? (
                      <span className="inline-flex items-center text-[9.5px] font-black text-rose-300 whitespace-nowrap">
                        <TrendingDown className="w-2.5 h-2.5 mr-0.5" />▼
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[9.5px] font-semibold text-slate-400 whitespace-nowrap">
                    {formatOddsPct(point.probPct)}
                    {Math.abs(deltaProb) >= 0.1
                      ? ` (${deltaProb > 0 ? `+${formatDecimal1(deltaProb)}` : formatDecimal1(deltaProb)}%)`
                      : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Note */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 tabular-nums">
        <span>
          전체 {totalRounds}R 시즌 중 {currentRound}R 완료 기준 실시간 산출
        </span>
        <span className="whitespace-nowrap">
          좌/우 스와이프 · 화살표 키로 탭 전환
        </span>
      </div>
    </div>
  );
});

export interface LiveOddsModalProps {
  titleHistory: readonly TitleOddsSnapshot[];
  mvpHistory: readonly MvpOddsSnapshot[];
  totalRounds: number;
  currentRound: number;
  userClubName: string;
  leagueName?: string;
  onClose: () => void;
}

export function LiveOddsModal({
  titleHistory,
  mvpHistory,
  totalRounds,
  currentRound,
  userClubName,
  leagueName,
  onClose,
}: LiveOddsModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose, true);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-odds-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden break-keep">
        <div className="modal-header sm:px-5">
          <div className="min-w-0">
            <h2 id="live-odds-modal-title" className="modal-title truncate">
              실시간 리그 배당 트래커
            </h2>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 truncate tabular-nums">
              {leagueName ? `${leagueName} · ` : ''}
              {currentRound === 0
                ? '시즌 개막 전(0R) 배당률'
                : `${currentRound}R / ${totalRounds}R 실시간 우승 · MVP 배당`}
            </p>
          </div>
          <button
            type="button"
            aria-label="배당 트래커 닫기"
            onClick={onClose}
            className="modal-close shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5">
          <LiveOddsGraphPanel
            titleHistory={titleHistory}
            mvpHistory={mvpHistory}
            totalRounds={totalRounds}
            currentRound={currentRound}
            userClubName={userClubName}
            isModal
          />
        </div>

        <div className="modal-footer justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary min-h-9 px-4 text-xs whitespace-nowrap"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
