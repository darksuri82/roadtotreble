import {
  Award,
  ChevronLeft,
  ChevronRight,
  History,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import {
  formatMvpEntryRecordText,
  formatOddsStepLabel,
  formatTitleEntryRecordText,
  normalizeLegacyDomesticSummary,
  resolveOddsListRank,
} from '../../engine/oddsEngine';
import {
  buildOddsGraphLinePaths,
  buildOddsGraphLinePoints,
  selectOddsGraphLineIds,
} from '../../engine/oddsGraphSeries';
import type { OddsGraphPoint } from '../../engine/oddsGraphSeries';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape, useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import type {
  MvpOddsEntry,
  MvpOddsSnapshot,
  TitleOddsEntry,
  TitleOddsSnapshot,
} from '../../types/game';
import {
  formatDecimal1,
  formatDecimal2,
  formatOddsMultiplier,
  formatOddsPct,
  round1,
  round2,
  keepDotsLeading,
} from '../../utils/numberFormat';

export type OddsCategoryTab = 'title' | 'mvp';
type OddsDisplayMode = 'odds' | 'prob';
export type OddsGraphMode = 'league' | 'ucl';

const CATEGORY_TABS: readonly OddsCategoryTab[] = ['title', 'mvp'];

const RIVAL_LINE_PALETTE = [
  '#38bdf8', // Sky
  '#a78bfa', // Violet
  '#fb7185', // Rose
  '#94a3b8', // Slate
  '#f472b6', // Pink
  '#2dd4bf', // Teal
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
  /** 'league' (Title + MVP) or 'ucl' (UCL Title + Ballon d'Or). Phase 4 Multiplayer can reuse both directly. */
  mode?: OddsGraphMode;
  primaryTabLabel?: string;
  secondaryTabLabel?: string;
  /** The player award beside the UCL title odds ('발롱도르'; story mode calls it '최우수 선수') */
  awardName?: string;
  footerContextText?: string;
  /** Disable internal swipe/arrow key listeners when embedded inside a parent tabbed modal/page */
  disableKeyAndSwipe?: boolean;
}

interface ChartSeries {
  id: string;
  label: string;
  isUser: boolean;
  color: string;
  /** in the selected round's top list (or the user's): drawn at full strength */
  isFocus: boolean;
  points: OddsGraphPoint[];
}

interface ActiveCardItem {
  id: string;
  label: string;
  /** place among every club or player; null when an old save did not keep it */
  rank: number | null;
  isUser: boolean;
  color: string;
  recordText: string;
  domesticSummary?: string;
  odds: number;
  probPct: number;
  isEliminated: boolean;
  /** v12.88 a won title reads "우승 확정" (no 1.01 price) */
  isClinched?: boolean;
  deltaProb: number;
  deltaOdds: number;
}

function getSnapshotLabel(
  snap: { round: number; label?: string },
): string {
  if (snap.label) return formatOddsStepLabel(snap.label);
  return snap.round === 0 ? '개막' : `${snap.round}R`;
}

function getSnapshotTitleLabel(
  snap: { round: number; label?: string },
  mode: OddsGraphMode,
): string {
  if (mode === 'ucl') {
    return getSnapshotLabel(snap);
  }
  return snap.round === 0 ? '개막(0R)' : `${snap.round}R`;
}

/**
 * Lightweight, zero-dependency Broadcast SVG Line Chart for League Title/MVP Odds
 * and UCL Title/Ballon d'Or Predictive Odds.
 * Supports interactive past-round time-machine selection showing exact historical records.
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
  mode = 'league',
  primaryTabLabel,
  secondaryTabLabel,
  awardName = '발롱도르',
  footerContextText,
  disableKeyAndSwipe = false,
}: LiveOddsGraphPanelProps) {
  const [category, setCategory] = useState<OddsCategoryTab>(defaultCategory);
  const [viewMode, setViewMode] = useState<OddsDisplayMode>('odds');
  const [pinnedRound, setPinnedRound] = useState<number | null>(null);
  const [hoveredRound, setHoveredRound] = useState<number | null>(null);

  const isUclMode = mode === 'ucl';
  const resolvedPrimaryTabLabel =
    primaryTabLabel ?? (isUclMode ? 'UCL 우승 배당' : '우승 배당');
  const resolvedSecondaryTabLabel =
    secondaryTabLabel ?? (isUclMode ? `${awardName} 배당` : '리그 MVP 배당');

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: CATEGORY_TABS,
    activeTab: category,
    onChangeTab: (next) => {
      setCategory(next);
      setPinnedRound(null);
      setHoveredRound(null);
    },
    isModal,
    enabled: !disableKeyAndSwipe,
  });

  const activeSnaps = category === 'title' ? titleHistory : mvpHistory;

  const latestSnap =
    activeSnaps.length > 0 ? activeSnaps[activeSnaps.length - 1] : null;
  const latestRound = latestSnap?.round ?? currentRound;

  const effectiveSelectedRound =
    pinnedRound !== null && activeSnaps.some((s) => s.round === pinnedRound)
      ? pinnedRound
      : hoveredRound !== null && activeSnaps.some((s) => s.round === hoveredRound)
        ? hoveredRound
        : latestRound;

  const activeSnapIndex = useMemo(() => {
    const idx = activeSnaps.findIndex((s) => s.round === effectiveSelectedRound);
    return idx >= 0 ? idx : Math.max(0, activeSnaps.length - 1);
  }, [activeSnaps, effectiveSelectedRound]);

  // Deterministic color map across all contenders in history + chart series for line rendering
  // v12.59.0: every contender who made a top list keeps an unbroken line (holes bridged, dashed)
  const { colorById, seriesList, maxOddsScale } = useMemo(() => {
    const colorMap = new Map<string, string>();
    if (activeSnaps.length === 0) {
      return {
        colorById: colorMap,
        seriesList: [] as ChartSeries[],
        maxOddsScale: 20,
      };
    }

    const latest = activeSnaps[activeSnaps.length - 1];
    const activeSnapForLines = activeSnaps[activeSnapIndex] ?? latest;
    let rivalIdx = 0;

    const assignColor = (id: string, isUser: boolean): string => {
      const existing = colorMap.get(id);
      if (existing) return existing;
      const c = isUser
        ? category === 'title'
          ? isUclMode
            ? '#38bdf8'
            : '#10b981'
          : '#f59e0b'
        : RIVAL_LINE_PALETTE[rivalIdx++ % RIVAL_LINE_PALETTE.length];
      colorMap.set(id, c);
      return c;
    };

    if (category === 'title') {
      const snaps = titleHistory;
      const latestEntries = (latest as TitleOddsSnapshot).entries;
      // Assign colors to latest contenders first so legend colors stay stable
      for (const e of latestEntries) assignColor(e.teamId, e.isUser);
      for (const snap of snaps) {
        for (const e of snap.entries) assignColor(e.teamId, e.isUser);
      }
      const activeIds = new Set(
        (activeSnapForLines as TitleOddsSnapshot).entries.map((e) => e.teamId),
      );
      const lineIds = selectOddsGraphLineIds<TitleOddsEntry>({
        snaps,
        activeSnapIndex,
        idOf: (e) => e.teamId,
        isUserOf: (e) => e.isUser,
        probOf: (e) => e.probabilityPct,
      });
      const built: ChartSeries[] = [];
      for (const id of lineIds) {
        let ref: TitleOddsEntry | undefined;
        for (let i = snaps.length - 1; i >= 0 && !ref; i -= 1) {
          ref = snaps[i].entries.find((e) => e.teamId === id);
        }
        if (!ref) continue;
        built.push({
          id,
          label: ref.isUser ? userClubName || ref.teamName : ref.teamName,
          isUser: ref.isUser,
          color: colorMap.get(id) ?? assignColor(id, ref.isUser),
          isFocus: activeIds.has(id) || ref.isUser,
          points: buildOddsGraphLinePoints<TitleOddsEntry>(snaps, id, (e) => e.teamId, (e) => ({
            odds: e.decimalOdds,
            probPct: e.probabilityPct,
            isEliminated: e.isEliminated,
          })),
        });
      }

      const activeOdds = built.flatMap((s) =>
        s.isFocus ? s.points.filter((p) => !p.isEliminated && !p.estimated).map((p) => p.odds) : [],
      );
      const rawMax = activeOdds.length > 0 ? Math.max(...activeOdds) : 15;
      const cappedMax = Math.min(80, Math.max(8, Math.ceil(rawMax / 5) * 5));
      return { colorById: colorMap, seriesList: built, maxOddsScale: cappedMax };
    }

    // MVP / Ballon d'Or
    const snaps = mvpHistory;
    const latestEntries = (latest as MvpOddsSnapshot).entries;
    for (const e of latestEntries) assignColor(e.playerId, e.isUserPlayer);
    for (const snap of snaps) {
      for (const e of snap.entries) assignColor(e.playerId, e.isUserPlayer);
    }
    const activeIds = new Set(
      (activeSnapForLines as MvpOddsSnapshot).entries.map((e) => e.playerId),
    );
    const lineIds = selectOddsGraphLineIds<MvpOddsEntry>({
      snaps,
      activeSnapIndex,
      idOf: (e) => e.playerId,
      isUserOf: (e) => e.isUserPlayer,
      probOf: (e) => e.probabilityPct,
    });
    const built: ChartSeries[] = [];
    for (const id of lineIds) {
      let ref: MvpOddsEntry | undefined;
      for (let i = snaps.length - 1; i >= 0 && !ref; i -= 1) {
        ref = snaps[i].entries.find((e) => e.playerId === id);
      }
      if (!ref) continue;
      built.push({
        id,
        label: ref.playerName,
        isUser: ref.isUserPlayer,
        color: colorMap.get(id) ?? assignColor(id, ref.isUserPlayer),
        isFocus: activeIds.has(id) || ref.isUserPlayer,
        points: buildOddsGraphLinePoints<MvpOddsEntry>(snaps, id, (e) => e.playerId, (e) => ({
          odds: e.decimalOdds,
          probPct: e.probabilityPct,
        })),
      });
    }

    const allOdds = built.flatMap((s) =>
      s.isFocus ? s.points.filter((p) => !p.estimated).map((p) => p.odds) : [],
    );
    const rawMax = allOdds.length > 0 ? Math.max(...allOdds) : 20;
    const cappedMax = Math.min(80, Math.max(10, Math.ceil(rawMax / 5) * 5));
    return { colorById: colorMap, seriesList: built, maxOddsScale: cappedMax };
  }, [activeSnaps, activeSnapIndex, category, titleHistory, mvpHistory, userClubName, isUclMode]);

  const activeSnap = activeSnaps[activeSnapIndex] ?? latestSnap;
  const prevSnap = activeSnapIndex > 0 ? activeSnaps[activeSnapIndex - 1] : null;
  const isViewingPastSnapshot =
    activeSnap !== null && latestSnap !== null && activeSnap.round !== latestSnap.round;

  // v12.88 on a phone the 620-wide viewBox was scaled to ~0.44x (axis text ~4px): draw the chart
  // at its real width there so labels stay readable
  const [chartBoxEl, setChartBoxEl] = useState<HTMLDivElement | null>(null);
  const [chartBoxW, setChartBoxW] = useState<number | null>(null);
  useEffect(() => {
    if (!chartBoxEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      setChartBoxW((prev) => (prev === w ? prev : w));
    });
    ro.observe(chartBoxEl);
    return () => ro.disconnect();
  }, [chartBoxEl]);
  const narrowChart = chartBoxW !== null && chartBoxW > 0 && chartBoxW < 480;
  const axisFontSize = narrowChart ? 10.5 : 9.5;

  // SVG layout coordinates
  const SVG_W = narrowChart ? Math.max(280, chartBoxW) : 620;
  const SVG_H = compact ? 188 : 226;
  const PAD_L = 46;
  const PAD_R = 18;
  const PAD_T = 16;
  const PAD_B = 28;
  const plotW = SVG_W - PAD_L - PAD_R;
  const plotH = SVG_H - PAD_T - PAD_B;

  const { xForSnapIndex, yForPoint, yTicks, xTickIndices } = useMemo(() => {
    const count = activeSnaps.length;
    const minRound = count > 0 ? activeSnaps[0].round : 0;
    const maxRound = count > 0 ? activeSnaps[count - 1].round : 0;
    const roundSpan = Math.max(1, maxRound - minRound);

    const xFn = (snapIdx: number) => {
      if (count <= 1) return PAD_L + plotW * 0.5;
      if (!isUclMode && maxRound > minRound) {
        const r = activeSnaps[snapIdx]?.round ?? minRound;
        return PAD_L + ((r - minRound) / roundSpan) * plotW;
      }
      return PAD_L + (snapIdx / (count - 1)) * plotW;
    };

    const yFn = (odds: number, probPct: number, isEliminated?: boolean) => {
      if (viewMode === 'prob') {
        const clamped = isEliminated ? 0 : Math.min(100, Math.max(0, probPct));
        return PAD_T + (1 - clamped / 100) * plotH;
      }
      if (isEliminated) {
        return PAD_T + plotH;
      }
      // Log-compressed odds scale with favorite (1.01배) at TOP, underdog at BOTTOM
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

    // Predictable, clean X-axis ticks (5R / 10R multiples for league, crisp stages for UCL)
    const ticks: number[] = [];
    if (count <= 1) {
      if (count === 1) ticks.push(0);
    } else if (count <= 8) {
      for (let i = 0; i < count; i += 1) ticks.push(i);
    } else if (!isUclMode) {
      const lastIdx = count - 1;
      const interval = maxRound <= 22 && !narrowChart ? 5 : 10;
      ticks.push(0);
      for (let r = interval; r < maxRound; r += interval) {
        const idx = activeSnaps.findIndex((s) => s.round === r);
        if (idx > 0 && idx < lastIdx) {
          ticks.push(idx);
        }
      }
      if (ticks[ticks.length - 1] !== lastIdx) {
        if (ticks.length >= 2 && xFn(lastIdx) - xFn(ticks[ticks.length - 1]) < 44) {
          ticks[ticks.length - 1] = lastIdx;
        } else {
          ticks.push(lastIdx);
        }
      }
    } else {
      const targetTickCount = narrowChart ? 4 : 6;
      const step = Math.max(1, Math.round((count - 1) / (targetTickCount - 1)));
      for (let i = 0; i < count; i += step) {
        ticks.push(i);
      }
      const lastIdx = count - 1;
      if (ticks[ticks.length - 1] !== lastIdx) {
        if (ticks.length >= 2 && xFn(lastIdx) - xFn(ticks[ticks.length - 1]) < 48) {
          ticks[ticks.length - 1] = lastIdx;
        } else {
          ticks.push(lastIdx);
        }
      }
    }

    return {
      xForSnapIndex: xFn,
      yForPoint: yFn,
      yTicks: yTickValues,
      xTickIndices: ticks,
    };
  }, [activeSnaps, viewMode, maxOddsScale, plotW, plotH, isUclMode, narrowChart]);

  // Quick milestone chips for 1-click timeline jumps (predictable 5R/10R/halfway milestones)
  const quickMilestoneIndices = useMemo(() => {
    const count = activeSnaps.length;
    if (count <= 1) return [] as number[];
    const picked = new Set<number>([0, count - 1]);
    if (isUclMode) {
      activeSnaps.forEach((s, idx) => {
        const lbl = s.label ?? '';
        if (lbl === 'MD8' || lbl === '16강' || lbl === '8강' || lbl === '4강' || lbl === '결승') {
          picked.add(idx);
        }
      });
    } else {
      const maxRound = activeSnaps[count - 1]?.round ?? 0;
      const halfRound = Math.floor(totalRounds / 2);
      const targets =
        maxRound <= 22
          ? [5, 10, 15, halfRound]
          : [10, halfRound, 30];
      for (const targetR of targets) {
        if (targetR <= 0 || targetR >= maxRound) continue;
        const idx = activeSnaps.findIndex((s) => s.round === targetR);
        if (idx > 0 && idx < count - 1) {
          picked.add(idx);
        }
      }
    }
    return Array.from(picked)
      .sort((a, b) => a - b)
      .slice(0, 6);
  }, [activeSnaps, isUclMode, totalRounds]);

  // Build cards directly from activeSnap so past-round clicks show EXACT past-round standings/stats & deltas
  const activeCardItems = useMemo<ActiveCardItem[]>(() => {
    if (!activeSnap) return [];
    if (category === 'title') {
      const snap = activeSnap as TitleOddsSnapshot;
      const prevEntries = (prevSnap as TitleOddsSnapshot | null)?.entries ?? [];
      const prevMap = new Map<string, TitleOddsEntry>(
        prevEntries.map((e) => [e.teamId, e]),
      );

      return snap.entries.map((entry, idx) => {
        const prev = prevMap.get(entry.teamId);
        const deltaProb = prev
          ? round1(entry.probabilityPct - prev.probabilityPct)
          : entry.deltaProbPct;
        const deltaOdds = prev
          ? round2(entry.decimalOdds - prev.decimalOdds)
          : entry.deltaOdds;
        return {
          id: entry.teamId,
          label: entry.isUser ? userClubName || entry.teamName : entry.teamName,
          rank: resolveOddsListRank(entry, idx),
          isUser: entry.isUser,
          color: colorById.get(entry.teamId) ?? (entry.isUser ? '#10b981' : '#38bdf8'),
          recordText: keepDotsLeading(formatTitleEntryRecordText(entry, snap.round)),
          domesticSummary: normalizeLegacyDomesticSummary(entry.domesticSummary),
          odds: entry.decimalOdds,
          probPct: entry.probabilityPct,
          isEliminated: Boolean(entry.isEliminated),
          isClinched: Boolean(entry.isClinched),
          deltaProb,
          deltaOdds,
        };
      });
    }

    const snap = activeSnap as MvpOddsSnapshot;
    const prevEntries = (prevSnap as MvpOddsSnapshot | null)?.entries ?? [];
    const prevMap = new Map<string, MvpOddsEntry>(
      prevEntries.map((e) => [e.playerId, e]),
    );

    return snap.entries.map((entry, idx) => {
      const prev = prevMap.get(entry.playerId);
      const deltaProb = prev
        ? round1(entry.probabilityPct - prev.probabilityPct)
        : entry.deltaProbPct;
      const deltaOdds = prev
        ? round2(entry.decimalOdds - prev.decimalOdds)
        : entry.deltaOdds;
      return {
        id: entry.playerId,
        label: entry.playerName,
        rank: resolveOddsListRank(entry, idx),
        isUser: entry.isUserPlayer,
        color: colorById.get(entry.playerId) ?? (entry.isUserPlayer ? '#f59e0b' : '#38bdf8'),
        recordText: formatMvpEntryRecordText(entry, snap.round),
        odds: entry.decimalOdds,
        probPct: entry.probabilityPct,
        isEliminated: false,
        deltaProb,
        deltaOdds,
      };
    });
  }, [activeSnap, prevSnap, category, userClubName, colorById]);

  if (activeSnaps.length === 0 || !activeSnap || !latestSnap) {
    return (
      <div className="empty-state">첫 라운드가 끝나면 배당이 나옵니다.</div>
    );
  }

  const activeTitleLabel = getSnapshotTitleLabel(activeSnap, mode);
  const latestTitleLabel = getSnapshotTitleLabel(latestSnap, mode);
  const prevTitleLabel = prevSnap ? getSnapshotTitleLabel(prevSnap, mode) : null;

  const stepRoundBy = (delta: -1 | 1) => {
    const nextIdx = Math.max(0, Math.min(activeSnaps.length - 1, activeSnapIndex + delta));
    const targetSnap = activeSnaps[nextIdx];
    if (!targetSnap) return;
    setHoveredRound(null);
    setPinnedRound(targetSnap.round === latestRound ? null : targetSnap.round);
  };

  const chartTitle =
    category === 'title'
      ? isUclMode
        ? '챔피언스리그 우승 배당'
        : '리그 우승 배당'
      : isUclMode
        ? `${awardName} 배당`
        : '리그 MVP 배당';

  return (
    <div {...(disableKeyAndSwipe ? {} : swipeHandlers)} className="space-y-3 break-keep">
      {/* Top Controls: Category Tabs + [배당률(배) / 확률(%)] */}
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
              setPinnedRound(null);
              setHoveredRound(null);
            }}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              category === 'title'
                ? isUclMode
                  ? 'border-sky-400/45 bg-raised text-white'
                  : 'border-emerald-400/40 bg-raised text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Trophy
              className={`w-3.5 h-3.5 shrink-0 ${
                isUclMode ? 'text-sky-400' : 'text-emerald-400'
              }`}
            />
            {resolvedPrimaryTabLabel}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === 'mvp'}
            onClick={() => {
              setCategory('mvp');
              setPinnedRound(null);
              setHoveredRound(null);
            }}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
              category === 'mvp'
                ? 'border-amber-400/40 bg-raised text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            {resolvedSecondaryTabLabel}
          </button>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas p-0.5 text-[10.5px] font-bold">
          <button
            type="button"
            onClick={() => setViewMode('odds')}
            className={`min-h-9 rounded px-2.5 py-1 whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'odds'
                ? 'bg-raised text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            배당
          </button>
          <button
            type="button"
            onClick={() => setViewMode('prob')}
            className={`min-h-9 rounded px-2.5 py-1 whitespace-nowrap cursor-pointer transition-colors ${
              viewMode === 'prob'
                ? 'bg-raised text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            확률
          </button>
        </div>
      </div>

      {/* Broadcast SVG Line Chart Container */}
      <div data-swipe-body className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2.5">
        {/* Chart Header + Past-Snapshot Time-Machine Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="font-bold text-slate-200">{chartTitle}</span>
            {isViewingPastSnapshot ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-amber-400/45 bg-amber-500/12 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                <History className="w-3 h-3 shrink-0 text-amber-300" />
                <span>{activeTitleLabel} 기준 배당</span>
                <button
                  type="button"
                  onClick={() => {
                    setPinnedRound(null);
                    setHoveredRound(null);
                  }}
                  className="hit-40 ml-0.5 inline-flex min-h-8 items-center gap-0.5 rounded border border-amber-300/40 bg-panel px-2 text-[10px] font-black text-white hover:border-emerald-400/60 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  지금({latestTitleLabel})으로
                </button>
              </span>
            ) : (
              <span
                className={`font-bold whitespace-nowrap ${
                  isUclMode ? 'text-sky-300' : 'text-emerald-300'
                }`}
              >
                · {activeTitleLabel} 기준
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 whitespace-nowrap">
            {viewMode === 'odds'
              ? '위에 있을수록 유력 · 점을 누르면 그때 배당'
              : '위에 있을수록 확률이 높음 · 점을 누르면 그때 확률'}
          </span>
        </div>

        {/* SVG Chart */}
        <div
          ref={setChartBoxEl}
          data-no-swipe="true"
          className="w-full overflow-hidden"
          onMouseLeave={() => setHoveredRound(null)}
        >
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label={chartTitle}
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
                  fontSize={axisFontSize}
                  fontWeight="700"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Baseline tick notch for EVERY recorded round so full-round coverage is visually clear */}
            {activeSnaps.map((snap, idx) => {
              const x = xForSnapIndex(idx);
              const isAct = idx === activeSnapIndex;
              return (
                <line
                  key={`notch-${snap.round}-${idx}`}
                  x1={x}
                  y1={PAD_T + plotH}
                  x2={x}
                  y2={PAD_T + plotH + (isAct ? 5 : 3)}
                  stroke={isAct ? '#10b981' : 'rgba(148,163,184,0.38)'}
                  strokeWidth={isAct ? '1.6' : '1'}
                />
              );
            })}

            {/* X-axis round/stage ticks */}
            {xTickIndices.map((idx) => {
              const snap = activeSnaps[idx];
              if (!snap) return null;
              const x = xForSnapIndex(idx);
              const isAct = idx === activeSnapIndex;
              // a long last label ("우승 확정") ends at the chart's edge instead of running past it
              const endsAtEdge = idx === activeSnaps.length - 1 && getSnapshotLabel(snap).length > 3;
              return (
                <text
                  key={`xt-${snap.round}-${idx}`}
                  x={endsAtEdge ? SVG_W - 2 : x}
                  y={SVG_H - 8}
                  textAnchor={endsAtEdge ? 'end' : 'middle'}
                  fill={isAct ? '#f8fafc' : '#64748b'}
                  fontSize={axisFontSize}
                  fontWeight={isAct ? '800' : '600'}
                >
                  {getSnapshotLabel(snap)}
                </text>
              );
            })}

            {/* Active Round Vertical Guide Line */}
            <line
              x1={xForSnapIndex(activeSnapIndex)}
              y1={PAD_T}
              x2={xForSnapIndex(activeSnapIndex)}
              y2={PAD_T + plotH}
              stroke={
                isViewingPastSnapshot
                  ? 'rgba(251,191,36,0.55)'
                  : isUclMode
                    ? 'rgba(56,189,248,0.45)'
                    : 'rgba(16,185,129,0.42)'
              }
              strokeWidth="1.4"
              strokeDasharray="3 2"
            />

            {/* Contender Lines (faded rivals, then focused rivals, then the user line on top) */}
            {[...seriesList]
              .sort(
                (a, b) =>
                  Number(a.isFocus) - Number(b.isFocus) || Number(a.isUser) - Number(b.isUser),
              )
              .map((s) => {
                if (s.points.length === 0) return null;
                const paths = buildOddsGraphLinePaths(s.points, (pt) => ({
                  x: xForSnapIndex(pt.snapIndex),
                  y: yForPoint(pt.odds, pt.probPct, pt.isEliminated),
                }));
                const activePt = s.points.find((p) => p.snapIndex === activeSnapIndex);
                const strokeW = s.isUser ? 2.8 : s.isFocus ? 1.55 : 1.1;
                const strokeO = s.isUser ? 1 : s.isFocus ? 0.72 : 0.26;
                const only = s.points.length === 1 ? s.points[0] : null;

                return (
                  <g key={s.id}>
                    {paths.solid && (
                      <path
                        d={paths.solid}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={strokeW}
                        strokeOpacity={strokeO}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    )}
                    {paths.dashed && (
                      <path
                        d={paths.dashed}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={strokeW}
                        strokeOpacity={strokeO * 0.85}
                        strokeDasharray="3 2.5"
                        strokeLinecap="round"
                      />
                    )}
                    {only && only.snapIndex !== activeSnapIndex && (
                      <circle
                        cx={xForSnapIndex(only.snapIndex)}
                        cy={yForPoint(only.odds, only.probPct, only.isEliminated)}
                        r={s.isUser ? 3 : 2.2}
                        fill={s.color}
                        fillOpacity={strokeO}
                      />
                    )}
                    {activePt && (s.isFocus || s.isUser) && (
                      <circle
                        cx={xForSnapIndex(activePt.snapIndex)}
                        cy={yForPoint(activePt.odds, activePt.probPct, activePt.isEliminated)}
                        r={s.isUser ? 4.5 : 3.2}
                        fill={activePt.estimated ? '#090d13' : s.color}
                        stroke={activePt.estimated ? s.color : '#090d13'}
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                );
              })}

            {/* Interactive full-height hit columns for click-pin & unpinned hover */}
            {activeSnaps.map((snap, idx) => {
              const cx = xForSnapIndex(idx);
              const prevX = idx > 0 ? xForSnapIndex(idx - 1) : PAD_L;
              const nextX =
                idx < activeSnaps.length - 1
                  ? xForSnapIndex(idx + 1)
                  : SVG_W - PAD_R;
              const xStart = idx === 0 ? PAD_L : (prevX + cx) / 2;
              const xEnd = idx === activeSnaps.length - 1 ? SVG_W - PAD_R : (cx + nextX) / 2;
              return (
                <rect
                  key={`hit-${snap.round}-${idx}`}
                  x={xStart}
                  y={PAD_T}
                  width={Math.max(8, xEnd - xStart)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    if (pinnedRound === null) setHoveredRound(snap.round);
                  }}
                  onClick={() => {
                    setHoveredRound(null);
                    setPinnedRound((prev) =>
                      prev === snap.round || snap.round === latestRound
                        ? null
                        : snap.round,
                    );
                  }}
                />
              );
            })}
          </svg>
        </div>

        {/* Interactive Timeline Scrubber + Quick Milestone Chips */}
        {activeSnaps.length > 1 && (
          <div
            data-no-swipe="true"
            className="flex flex-col gap-2 border-t border-line pt-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <button
                type="button"
                aria-label="이전 라운드"
                disabled={activeSnapIndex <= 0}
                onClick={() => stepRoundBy(-1)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="라운드 고르기"
                min={0}
                max={activeSnaps.length - 1}
                step={1}
                value={activeSnapIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  const target = activeSnaps[idx];
                  if (!target) return;
                  setHoveredRound(null);
                  setPinnedRound(target.round === latestRound ? null : target.round);
                }}
                className="h-1.5 pointer-coarse:h-9 flex-1 min-w-0 cursor-pointer accent-emerald-400"
              />
              <button
                type="button"
                aria-label="다음 라운드"
                disabled={activeSnapIndex >= activeSnaps.length - 1}
                onClick={() => stepRoundBy(1)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[52px] text-right font-mono text-[10.5px] font-extrabold text-slate-200 tabular-nums whitespace-nowrap">
                {getSnapshotLabel(activeSnap)}
              </span>
            </div>

            {quickMilestoneIndices.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                {quickMilestoneIndices.map((idx) => {
                  const s = activeSnaps[idx];
                  if (!s) return null;
                  const isAct = idx === activeSnapIndex;
                  return (
                    <button
                      key={`chip-${s.round}-${idx}`}
                      type="button"
                      onClick={() => {
                        setHoveredRound(null);
                        setPinnedRound(s.round === latestRound ? null : s.round);
                      }}
                      className={`min-h-8 min-w-9 rounded border px-2 py-0.5 text-[10px] font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                        isAct
                          ? isViewingPastSnapshot
                            ? 'border-amber-400/60 bg-amber-500/18 text-amber-200'
                            : isUclMode
                              ? 'border-sky-400/60 bg-sky-500/18 text-sky-200'
                              : 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200'
                          : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      {getSnapshotLabel(s)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Selected Round Exact Snapshot Cards */}
        <div className="space-y-1.5 border-t border-line pt-2.5 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
            <span className="font-bold text-slate-300">
              {activeTitleLabel} 배당 순위와 그때 기록
            </span>
            {prevTitleLabel && (
              <span className="text-slate-500 whitespace-nowrap">
                {prevTitleLabel} → {activeTitleLabel} 변화
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
            {activeCardItems.map((item, listIdx) => {
              const up = !item.isEliminated && item.deltaProb > 0.05;
              const down = !item.isEliminated && item.deltaProb < -0.05;
              const oddsDeltaVisible =
                !item.isEliminated && Math.abs(item.deltaOdds) >= 0.05;
              // my own row is added under the top five even when it stands far below them
              const skipsPlaces = item.rank === null || item.rank > listIdx + 1;
              return (
                <Fragment key={`${activeSnap.round}-${item.id}`}>
                {skipsPlaces && (
                  <div aria-hidden="true" className="text-center text-[11px] leading-none text-slate-500 sm:hidden">
                    ⋯
                  </div>
                )}
                <div
                  className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 min-w-0 overflow-hidden ${
                    item.isUser
                      ? isUclMode
                        ? 'border-sky-400/50 bg-sky-500/[0.10]'
                        : 'border-emerald-400/45 bg-emerald-500/[0.08]'
                      : item.isEliminated
                        ? 'border-line bg-panel/60 opacity-75'
                        : 'border-line bg-panel'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.isEliminated ? '#64748b' : item.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-mono text-[10px] font-bold text-slate-500 shrink-0">
                          {item.rank === undefined || item.rank === null ? '–' : `${item.rank}.`}
                        </span>
                        <span className="min-w-0 break-keep text-[11px] font-extrabold leading-tight text-white">
                          {item.label}
                        </span>
                        {item.isUser && (
                          <span
                            className={`rounded px-1 py-px text-[10px] font-black shrink-0 whitespace-nowrap ${
                              isUclMode
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            내 팀
                          </span>
                        )}
                      </div>
                      <div className="break-keep text-[10px] leading-snug text-slate-400">
                        {item.recordText}
                      </div>
                      {isUclMode &&
                        category === 'title' &&
                        item.domesticSummary &&
                        item.domesticSummary !== item.recordText && (
                          <div className="break-keep text-[10px] leading-snug text-sky-300">
                            자국 {item.domesticSummary}
                          </div>
                        )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {item.isClinched ? (
                      <>
                        <div className="inline-flex items-center justify-end">
                          <span className="rounded border border-emerald-500/45 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-black text-emerald-300 whitespace-nowrap">
                            우승 확정
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                          100%
                        </div>
                      </>
                    ) : item.isEliminated ? (
                      <>
                        <div className="inline-flex items-center justify-end">
                          <span className="rounded border border-rose-500/40 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-black text-rose-300 whitespace-nowrap">
                            {isUclMode ? '탈락' : '우승 불가'}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                          0.0%
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-end gap-1">
                          <span className="font-display text-xs font-black text-white whitespace-nowrap">
                            {formatOddsMultiplier(item.odds)}
                          </span>
                          {up ? (
                            <span className="inline-flex items-center text-[10px] font-black text-emerald-300 whitespace-nowrap">
                              <TrendingUp className="w-3 h-3" aria-label="오름" />
                            </span>
                          ) : down ? (
                            <span className="inline-flex items-center text-[10px] font-black text-rose-300 whitespace-nowrap">
                              <TrendingDown className="w-3 h-3" aria-label="내림" />
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                          {formatOddsPct(item.probPct)}
                          {Math.abs(item.deltaProb) >= 0.1
                            ? ` (${item.deltaProb > 0 ? `+${formatDecimal1(item.deltaProb)}` : formatDecimal1(item.deltaProb)}%)`
                            : oddsDeltaVisible
                              ? ` (${item.deltaOdds > 0 ? `+${formatDecimal2(item.deltaOdds)}` : formatDecimal2(item.deltaOdds)})`
                              : ''}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Note */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500 tabular-nums">
        <span>
          {footerContextText ??
            (isUclMode
              ? `챔피언스리그 ${activeSnaps.length}개 라운드 · 누르면 그때 기록`
              : `${currentRound}R까지 반영 (전체 ${totalRounds}R)`)}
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
  mode?: OddsGraphMode;
  defaultCategory?: OddsCategoryTab;
  title?: string;
  subtitle?: string;
  awardName?: string;
  onClose: () => void;
}

export function LiveOddsModal({
  titleHistory,
  mvpHistory,
  totalRounds,
  currentRound,
  userClubName,
  leagueName,
  mode = 'league',
  defaultCategory = 'title',
  title,
  subtitle,
  awardName = '발롱도르',
  onClose,
}: LiveOddsModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose, true);

  const isUcl = mode === 'ucl';
  const modalTitle =
    title ?? (isUcl ? `챔피언스리그 · ${awardName} 배당` : '리그 배당');
  const modalSubtitle =
    subtitle ??
    (isUcl
      ? `${leagueName ? `${leagueName} · ` : ''}라운드마다 바뀌는 우승 · ${awardName} 배당`
      : `${leagueName ? `${leagueName} · ` : ''}${
          currentRound === 0
            ? '개막 전 배당'
            : `${currentRound}R / ${totalRounds}R · 우승과 MVP`
        }`);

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
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden break-keep">
        <div className="modal-header sm:px-5 shrink-0">
          <div className="min-w-0">
            <h2
              id="live-odds-modal-title"
              className={`modal-title ${isUcl ? 'modal-title--sky' : ''}`}
            >
              {modalTitle}
            </h2>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 tabular-nums">
              {modalSubtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="modal-close shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5">
          <LiveOddsGraphPanel
            titleHistory={titleHistory}
            mvpHistory={mvpHistory}
            totalRounds={totalRounds}
            currentRound={currentRound}
            userClubName={userClubName}
            mode={mode}
            defaultCategory={defaultCategory}
            isModal
          />
        </div>

        <div className="modal-footer justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost min-h-9 px-4 text-xs whitespace-nowrap"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
