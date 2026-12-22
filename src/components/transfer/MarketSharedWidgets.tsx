import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FastForward,
  Lock,
  Radio,
  RotateCcw,
  Sparkles,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { applyTalkToOffer, getSaleTalkId } from '../../engine/clubBusinessEngine';
import { formatKnownPlayerAge } from '../../engine/dynastyAgingEngine';
import { computeSaleNetProceeds } from '../../engine/transferEngine';
import type {
  MarketPreviewSlotRef,
  MarketSquadPreviewResult,
} from '../../engine/marketPreviewEngine';
import type {
  FormationId,
  ManagerTraitId,
  StaffCoachId,
  WinterSellOffer,
} from '../../types/game';
import type { Club, LeagueId, PlayerSeasonStats, TacticId } from '../../types/league';
import { formatPlayerRecordName, type Player } from '../../types/player';
import { formatDecimal1, formatEuroM, formatSignedDelta1, formatSignedInt } from '../../utils/numberFormat';
import { useGame } from '../../store/GameContext';
import { PriceTalkPanel } from '../club/PriceTalkPanel';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import {
  type BudgetPreviewState,
  getHeroOvrColor,
  MARKET_POS_CHIP_CLASS,
  type StarterComparison,
} from './marketUiUtils';
import { ELITE_PAIR_MIN_OVR } from '../../engine/chemistryEngine';

export function CompactFourStats({
  player,
  dense = false,
}: {
  player: Player;
  dense?: boolean;
}) {
  const stats = [
    { label: 'ATT', value: player.att, hl: player.position === 'FW' },
    { label: 'MID', value: player.mid, hl: player.position === 'MF' },
    {
      label: 'DEF',
      value: player.def,
      hl: player.position === 'DF' || player.position === 'GK',
    },
    { label: 'STA', value: player.stamina, hl: false },
  ];

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {stats.map((s) => {
        const pct = Math.max(
          14,
          Math.min(100, Math.round(((s.value - 35) / 64) * 100)),
        );
        return (
          <div
            key={s.label}
            className={`rounded border border-white/[0.06] bg-[#0a1019] ${
              dense ? 'px-1.5 py-1' : 'px-2 py-1.5'
            } space-y-1`}
          >
            <div className="flex items-baseline justify-between gap-1 tabular-nums">
              <span className="text-[9px] font-bold tracking-wider text-slate-500">
                {s.label}
              </span>
              <span
                className={`text-[11px] font-black leading-none ${
                  s.hl ? 'text-emerald-300' : 'text-slate-200'
                }`}
              >
                {s.value}
              </span>
            </div>
            <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full rounded-full ${
                  s.hl ? 'bg-emerald-400/85' : 'bg-slate-400/50'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function StarterCompareStrip({
  comparison,
}: {
  comparison: StarterComparison;
}) {
  const toneClass =
    comparison.verdict === 'upgrade'
      ? 'border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-200'
      : comparison.verdict === 'even'
        ? 'border-sky-500/25 bg-sky-500/[0.07] text-sky-200'
        : comparison.verdict === 'fill'
          ? 'border-amber-500/25 bg-amber-500/[0.07] text-amber-200'
          : 'border-white/[0.06] bg-white/[0.02] text-slate-400';

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[10.5px] font-semibold tabular-nums ${toneClass}`}
    >
      <span className="truncate">{comparison.lineLabel}</span>
      <span className="shrink-0 font-black whitespace-nowrap">
        {comparison.deltaBadge}
      </span>
    </div>
  );
}

export interface CompareSquadOption {
  player: Player;
  roleLabel: string;
  isStarter: boolean;
}

export function StarterHeadToHeadCard({
  target,
  comparison,
  squadOptions,
  selectedComparePlayerId,
  onSelectComparePlayerId,
}: {
  target: Player;
  comparison: StarterComparison;
  squadOptions?: readonly CompareSquadOption[];
  selectedComparePlayerId?: string | null;
  onSelectComparePlayerId?: (playerId: string | null) => void;
}) {
  const verdictPill =
    comparison.verdict === 'upgrade'
      ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200'
      : comparison.verdict === 'even'
        ? 'border-sky-400/35 bg-sky-500/[0.12] text-sky-200'
        : comparison.verdict === 'fill'
          ? 'border-amber-400/35 bg-amber-500/[0.12] text-amber-200'
          : 'border-white/[0.08] bg-white/[0.03] text-slate-300';

  const compareRows = [
    { label: 'ATT', val: target.att, delta: comparison.attDelta },
    { label: 'MID', val: target.mid, delta: comparison.midDelta },
    { label: 'DEF', val: target.def, delta: comparison.defDelta },
    { label: 'STA', val: target.stamina, delta: comparison.staDelta },
  ];

  const samePosQuickOptions = squadOptions
    ? squadOptions
        .filter((opt) => opt.player.position === target.position)
        .slice(0, 5)
    : [];

  return (
    <div className="rounded-lg border border-white/[0.07] bg-[#0a1019] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold tracking-wide text-slate-400 whitespace-nowrap">
          우리 팀 1:1 비교
        </span>
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums whitespace-nowrap ${verdictPill}`}
        >
          {comparison.verdict === 'upgrade'
            ? `비교 대비 ▲+${comparison.delta} 업그레이드`
            : comparison.verdict === 'even'
              ? '동급 · 로테이션 경쟁'
              : comparison.verdict === 'fill'
                ? '포지션 신규 보강'
                : `비교 대비 ${comparison.delta}`}
        </span>
      </div>

      {/* Quick Compare Target Switcher (dropdown + same-position chips) */}
      {squadOptions && squadOptions.length > 0 && onSelectComparePlayerId && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="1:1 비교 대상 선택"
              value={selectedComparePlayerId ?? '__AUTO__'}
              onChange={(e) =>
                onSelectComparePlayerId(
                  e.target.value === '__AUTO__' ? null : e.target.value,
                )
              }
              className="flex-1 min-w-0 rounded-md border border-white/[0.09] bg-[#101723] px-2 py-1 text-[11px] font-semibold text-slate-200 focus:border-emerald-400/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              <option value="__AUTO__">
                자동 추천 (동포지션 주전 우선)
              </option>
              {squadOptions.map((opt) => (
                <option key={opt.player.id} value={opt.player.id}>
                  [{opt.roleLabel}] {opt.player.mainPositions[0] ?? opt.player.position}{' '}
                  {opt.player.name} (OVR {opt.player.ovr})
                </option>
              ))}
            </select>
            {selectedComparePlayerId && (
              <button
                type="button"
                onClick={() => onSelectComparePlayerId(null)}
                title="자동 추천 대상으로 복원"
                className="rounded-md border border-white/[0.09] bg-[#101723] px-2 py-1 text-[10px] font-bold text-slate-400 hover:text-white whitespace-nowrap cursor-pointer"
              >
                자동
              </button>
            )}
          </div>

          {samePosQuickOptions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1">
              {samePosQuickOptions.map((opt) => {
                const isActive =
                  comparison.comparePlayer?.id === opt.player.id;
                return (
                  <button
                    key={opt.player.id}
                    type="button"
                    onClick={() => onSelectComparePlayerId(opt.player.id)}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'border-emerald-400/50 bg-emerald-500/[0.14] text-emerald-100'
                        : 'border-white/[0.07] bg-[#0e1522] text-slate-400 hover:border-white/[0.15] hover:text-slate-200'
                    }`}
                  >
                    {opt.player.name} {opt.player.ovr}
                    {!opt.isStarter ? ' (후보)' : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {comparison.comparePlayer ? (
        <>
          <div className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#101723] px-2.5 py-2 text-xs">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-500">비교 대상 (내 스쿼드)</div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1 py-px text-[9.5px] font-extrabold text-slate-300 shrink-0">
                  {comparison.comparePosLabel}
                </span>
                <span className="font-bold text-slate-200 truncate">
                  {comparison.comparePlayer.name}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <span className="font-display text-lg font-black text-slate-300">
                {comparison.comparePlayer.ovr}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              <span
                className={`font-display text-lg font-black ${
                  comparison.delta > 0
                    ? 'text-emerald-300'
                    : comparison.delta === 0
                      ? 'text-sky-300'
                      : 'text-slate-300'
                }`}
              >
                {target.ovr}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 tabular-nums">
            {compareRows.map((row) => (
              <div
                key={row.label}
                className="rounded border border-white/[0.05] bg-[#0e1522] px-2 py-1.5 text-center"
              >
                <div className="text-[9px] font-bold text-slate-500">{row.label}</div>
                <div className="mt-0.5 text-xs font-black text-white leading-none">
                  {row.val}
                </div>
                <div
                  className={`mt-1 text-[9.5px] font-extrabold leading-none ${
                    row.delta > 0
                      ? 'text-emerald-300'
                      : row.delta < 0
                        ? 'text-rose-300/85'
                        : 'text-slate-500'
                  }`}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta === 0 ? '—' : row.delta}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="text-[11px] text-slate-400">
          현재 스쿼드에 동일 포지션 주전이 없어 즉시 전력 보강 효과가 큽니다.
        </div>
      )}
    </div>
  );
}

const SCAN_DURATION_MS = 1320;
const OFFER_STAGGER_MS = 200;

interface MarketSellNegotiationDeskProps {
  player: Player | null;
  roleLabel?: '선발' | '벤치';
  marketValueM: number;
  playerStats?: PlayerSeasonStats;
  offers: WinterSellOffer[];
  noBidReason?: string | null;
  alreadyPitched?: boolean;
  quickSaleOffer?: WinterSellOffer | null;
  quickSaleUsed?: boolean;
  availableCashM: number;
  inquiryNonce: number;
  isSoleGk: boolean;
  isLoanedIn: boolean;
  canSellOrRelease: boolean;
  blockReason?: string;
  onAcceptOffer: (payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    cashM: number;
    isQuickSale?: boolean;
  }) => void;
  onReleasePlayer: (playerId: string) => void;
  onDismiss: () => void;
  onInspectPlayer: (player: Player) => void;
  onPreviewBudget: (preview: BudgetPreviewState | null) => void;
  compactMobile?: boolean;
}

export function MarketSellNegotiationDesk({
  player,
  roleLabel,
  marketValueM,
  playerStats,
  offers,
  noBidReason = null,
  alreadyPitched = false,
  quickSaleOffer = null,
  quickSaleUsed = false,
  availableCashM,
  inquiryNonce,
  isSoleGk,
  isLoanedIn,
  canSellOrRelease,
  blockReason,
  onAcceptOffer,
  onReleasePlayer,
  onDismiss,
  onInspectPlayer,
  onPreviewBudget,
  compactMobile = false,
}: MarketSellNegotiationDeskProps) {
  const { state } = useGame();
  const [phase, setPhase] = useState<'scanning' | 'arrived'>('scanning');
  const [progressPct, setProgressPct] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [confirmRelease, setConfirmRelease] = useState(false);

  const scanTimerRef = useRef<number | null>(null);
  const revealTimersRef = useRef<number[]>([]);

  const clearAllTimers = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    revealTimersRef.current.forEach((id) => window.clearTimeout(id));
    revealTimersRef.current = [];
  };

  const triggerStaggeredReveal = (count: number, instant = false) => {
    clearAllTimers();
    setProgressPct(100);
    setPhase('arrived');
    if (instant || count <= 0) {
      setRevealedCount(count);
      return;
    }
    setRevealedCount(0);
    for (let i = 0; i < count; i += 1) {
      const tid = window.setTimeout(() => {
        setRevealedCount(i + 1);
      }, 90 + i * OFFER_STAGGER_MS);
      revealTimersRef.current.push(tid);
    }
  };

  useEffect(() => {
    clearAllTimers();
    setConfirmRelease(false);

    if (!player || !canSellOrRelease) {
      setPhase('arrived');
      setProgressPct(100);
      setRevealedCount(0);
      return () => clearAllTimers();
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || alreadyPitched) {
      triggerStaggeredReveal(offers.length, true);
      return () => clearAllTimers();
    }

    setPhase('scanning');
    setProgressPct(0);
    setRevealedCount(0);

    const startedAt = Date.now();
    scanTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / SCAN_DURATION_MS) * 100));
      setProgressPct(pct);
      if (elapsed >= SCAN_DURATION_MS) {
        triggerStaggeredReveal(offers.length, false);
      }
    }, 40);

    return () => clearAllTimers();
  }, [player?.id, inquiryNonce, canSellOrRelease, offers.length, alreadyPitched]);

  if (!player) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#101723] p-6 text-center space-y-2.5">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#0a1019]">
          <Radio className="w-4 h-4 text-emerald-400/80" />
        </div>
        <div className="text-sm font-extrabold text-white break-keep">
          이적 협상 데스크 대기 중
        </div>
        <p className="text-xs text-slate-400 leading-relaxed break-keep max-w-xs mx-auto">
          스쿼드에서 <strong className="text-slate-200">[오퍼 타진]</strong>을 누르면 구단 오퍼가 도착합니다 · 선수별 시장당 1회
        </p>
      </div>
    );
  }

  const scanLabel =
    progressPct < 52
      ? '유럽 5대 리그 구단들의 포지션 수요·재정력 스캔 중...'
      : '관심 구단 영입 위원회의 공식 입찰 응답 수신 중...';

  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#101723] text-slate-100">
      {/* Subtle 2px top accent */}
      <div className="h-[2px] w-full bg-gradient-to-r from-emerald-400/75 via-sky-400/60 to-amber-400/70" />

      {/* Player Dossier Header */}
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5 bg-[#0d1420]">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[player.position]}`}
            >
              {player.mainPositions[0] ?? player.position}
            </span>
            {roleLabel && (
              <span className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-px text-[9.5px] font-bold text-slate-300 whitespace-nowrap">
                {roleLabel}
              </span>
            )}
            <CountryFlagSvg code={player.nationalityCode} size="xs" />
            <button
              type="button"
              onClick={() => onInspectPlayer(player)}
              className="text-sm font-black text-white truncate hover:underline underline-offset-2 cursor-pointer text-left"
            >
              {formatPlayerRecordName(player)}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
            {formatKnownPlayerAge(player) && (
              <>
                <span>{formatKnownPlayerAge(player)}</span>
                <span>·</span>
              </>
            )}
            <span>
              추정 시장가 <strong className="text-slate-200">€{marketValueM}M</strong>
            </span>
            {playerStats && playerStats.appearances > 0 && (
              <>
                <span>·</span>
                <span>
                  {playerStats.appearances}경기 · 평점 {playerStats.avgRating.toFixed(2)}
                  {playerStats.goals > 0 ? ` · ${playerStats.goals}골` : ''}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-right tabular-nums">
            <div className={`font-display text-2xl font-black leading-none ${getHeroOvrColor(player.ovr)}`}>
              {player.ovr}
            </div>
            <div className="text-[9px] font-bold text-slate-500 mt-0.5">OVR</div>
          </div>
          {compactMobile && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="협상 패널 닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body: Locked vs Scanning vs Incoming Love Calls */}
      <div className="p-4 space-y-3.5">
        {!canSellOrRelease ? (
          <div className="rounded-lg border border-amber-400/30 bg-amber-500/[0.07] p-4 flex items-start gap-2.5 text-xs text-amber-100 break-keep">
            <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-extrabold">
                {isLoanedIn
                  ? '단기 임대 선수는 매각·방출할 수 없습니다'
                  : isSoleGk
                    ? '팀 내 유일한 골키퍼는 보호 잠금 상태입니다'
                    : '현재 매각·방출할 수 없습니다'}
              </div>
              <p className="text-[11px] text-amber-200/80">
                {blockReason ??
                  (isLoanedIn
                    ? '임대 선수는 시즌 종료 후 원소속 구단으로 자동 복귀합니다.'
                    : '최소 1명의 골키퍼를 스쿼드에 유지해야 합니다.')}
              </p>
            </div>
          </div>
        ) : phase === 'scanning' ? (
          <button
            type="button"
            onClick={() => triggerStaggeredReveal(offers.length, false)}
            className="w-full rounded-lg border border-white/[0.08] bg-[#0a1019] px-4 py-6 text-center space-y-3.5 cursor-pointer hover:border-emerald-400/30 transition-colors"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/[0.09]">
              <Radio className="w-4 h-4 text-emerald-300 animate-pulse" />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-extrabold text-white break-keep">
                {scanLabel}
              </div>
              <div className="text-[10.5px] text-slate-400 tabular-nums">
                시장가 €{marketValueM}M 기준 관심 구단 스캔 중
              </div>
            </div>

            <div className="mx-auto w-full max-w-xs space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400/80 to-sky-400/85 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <FastForward className="w-3 h-3" />
                  눌러서 바로 보기
                </span>
                <span className="text-emerald-300 font-bold">{progressPct}%</span>
              </div>
            </div>
          </button>
        ) : (
          <>
            {/* Arrived Love Calls Header */}
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex items-center gap-1.5 text-xs font-extrabold ${
                  offers.length > 0 ? 'text-emerald-200' : 'text-amber-200'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    offers.length > 0 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span>
                  {offers.length > 0
                    ? `도착한 공식 러브콜 (${offers.length}건)`
                    : '관심 구단 없음 (0건)'}
                </span>
              </div>
              <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                현재 예산 €{availableCashM}M
              </span>
            </div>

            {offers.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3.5 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-200 break-keep">
                    이번 시장에서는 공식 현금 오퍼가 접수되지 않았습니다
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed break-keep">
                    {noBidReason ??
                      '타 구단의 포지션 보강 우선순위와 맞지 않아 이번 시장에서 입찰이 들어오지 않았습니다.'}
                  </p>
                  <div className="pt-1 text-[10px] text-slate-500 break-keep">
                    • 선수별 오퍼 타진은 이적시장당 1회로 제한됩니다.
                  </div>
                </div>

                {/* OVR 77+ Safety Valve: 1-Time -30% Quick-Sale Escape Hatch */}
                {quickSaleOffer && !quickSaleUsed ? (() => {
                  const quickProceeds = computeSaleNetProceeds(quickSaleOffer.offerCashM);
                  return (
                  <div
                    onMouseEnter={() =>
                      onPreviewBudget({
                        deltaM: quickProceeds.netProceedsM,
                        label: `${player.name} 할인 급매 (실수령)`,
                      })
                    }
                    onMouseLeave={() => onPreviewBudget(null)}
                    className="relative overflow-hidden rounded-lg border border-amber-400/40 bg-[#141925] p-3 space-y-2.5"
                  >
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-400/80 to-amber-300" />
                    <div className="flex items-start justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <JerseySvg
                          primaryColor={quickSaleOffer.buyingClub.primaryColor}
                          secondaryColor={quickSaleOffer.buyingClub.secondaryColor}
                          pattern={quickSaleOffer.buyingClub.pattern}
                          label={quickSaleOffer.buyingClub.shortName}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-amber-400/45 bg-amber-500/[0.15] px-1.5 py-px text-[9px] font-black text-amber-200 whitespace-nowrap">
                              할인 급매 탈출구 · 1회
                            </span>
                            <span className="text-xs font-black text-white truncate">
                              {quickSaleOffer.buyingClub.name}
                            </span>
                            <span className="text-[9.5px] font-bold text-slate-400 whitespace-nowrap">
                              {quickSaleOffer.leagueLabel}
                            </span>
                            {quickSaleOffer.depreciationReason && (
                              <span className="rounded border border-rose-400/35 bg-rose-500/[0.12] px-1.5 py-px text-[9px] font-bold text-rose-200 whitespace-nowrap">
                                {quickSaleOffer.depreciationReason}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300 leading-snug break-keep">
                            {quickSaleOffer.pitch}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-display text-lg font-black text-amber-300 leading-none">
                          +€{quickProceeds.netProceedsM}M
                        </div>
                        <div className="mt-1 text-[9.5px] font-extrabold text-amber-200/85 whitespace-nowrap">
                          합의 €{quickProceeds.grossFeeM}M · 실수령
                        </div>
                      </div>
                    </div>
                    <div className="rounded border border-white/[0.06] bg-[#0a1019] px-2.5 py-1.5 text-[10.5px] text-slate-300 tabular-nums break-keep">
                      합의 이적료 <strong className="text-white">€{quickProceeds.grossFeeM}M</strong> · 수수료(-15%){' '}
                      <strong className="text-rose-300">-€{quickProceeds.commissionFeeM}M</strong> → 실수령{' '}
                      <strong className="text-amber-300">€{quickProceeds.netProceedsM}M</strong>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
                      <div className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                        예산{' '}
                        <span className="text-slate-300">€{availableCashM}M</span>{' '}
                        <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                        <strong className="text-amber-300">
                          €{availableCashM + quickProceeds.netProceedsM}M
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewBudget(null);
                          onAcceptOffer({
                            playerId: player.id,
                            buyingClub: quickSaleOffer.buyingClub,
                            buyingLeagueId: quickSaleOffer.buyingLeagueId,
                            cashM: quickSaleOffer.offerCashM,
                            isQuickSale: true,
                          });
                        }}
                        className="inline-flex min-h-8 items-center justify-center rounded-md border border-amber-400/55 bg-amber-500/[0.18] px-3 py-1 text-[11.5px] font-extrabold text-amber-100 hover:border-amber-300/80 hover:bg-amber-500/[0.28] hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                      >
                        할인 급매 처분 (실수령 +€{quickProceeds.netProceedsM}M)
                      </button>
                    </div>
                  </div>
                  );
                })() : player.ovr < 77 ? (
                  <div className="rounded-lg border border-white/[0.06] bg-[#0b111b] px-3 py-2 text-[11px] text-slate-400 break-keep leading-relaxed">
                    <strong className="text-slate-300">OVR 76 이하</strong> 선수는 할인 급매(-30%) 대상이 아닙니다. 잔류시키거나 아래 <strong className="text-rose-200">자유계약(FA) 즉시 방출(€0)</strong>로 스쿼드 자리를 확보할 수 있습니다.
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2.5">
                {offers.slice(0, revealedCount).map((listed) => {
                  const talkId = getSaleTalkId(
                    player.id,
                    listed.buyingClub.id,
                    state.phase === 'offseason' ? 'summer' : 'winter',
                  );
                  const talked = applyTalkToOffer(state.season?.clubBusiness, talkId, listed.offerCashM);
                  const offer = { ...listed, offerCashM: talked.priceM };
                  const proceeds = computeSaleNetProceeds(offer.offerCashM);
                  const afterCashM = availableCashM + proceeds.netProceedsM;
                  const isPremium = offer.deltaPct >= 0;

                  return (
                    <div
                      key={offer.id}
                      onMouseEnter={() =>
                        onPreviewBudget({
                          deltaM: proceeds.netProceedsM,
                          label: `${player.name} 매각 (실수령)`,
                        })
                      }
                      onMouseLeave={() => onPreviewBudget(null)}
                      className="market-offer-in relative overflow-hidden rounded-lg border border-white/[0.09] bg-[#0b121e] p-3 space-y-2.5 hover:border-emerald-400/35 transition-colors"
                    >
                      <div
                        className={`absolute inset-x-0 top-0 h-[2px] ${
                          offer.deltaPct >= 10
                            ? 'bg-gradient-to-r from-amber-400/85 to-emerald-400/85'
                            : isPremium
                              ? 'bg-emerald-400/70'
                              : 'bg-sky-400/55'
                        }`}
                      />

                      <div className="flex items-start justify-between gap-2.5 pt-0.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <JerseySvg
                            primaryColor={offer.buyingClub.primaryColor}
                            secondaryColor={offer.buyingClub.secondaryColor}
                            pattern={offer.buyingClub.pattern}
                            label={offer.buyingClub.shortName}
                            size={34}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs sm:text-[13px] font-black text-white truncate">
                                {offer.buyingClub.name}
                              </span>
                              <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-px text-[9.5px] font-bold text-slate-300 whitespace-nowrap">
                                {offer.leagueLabel}
                              </span>
                              {offer.demandTag && (
                                <span className="rounded border border-sky-400/30 bg-sky-500/[0.10] px-1.5 py-px text-[9px] font-extrabold text-sky-200 whitespace-nowrap">
                                  {offer.demandTag}
                                </span>
                              )}
                              {offer.depreciationReason && (
                                <span className="rounded border border-rose-400/35 bg-rose-500/[0.12] px-1.5 py-px text-[9px] font-bold text-rose-200 whitespace-nowrap">
                                  {offer.depreciationReason}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug break-keep">
                              &ldquo;{offer.pitch}&rdquo;
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-display text-lg font-black text-emerald-300 leading-none">
                            +€{proceeds.netProceedsM}M
                          </div>
                          <div
                            className={`mt-1 inline-block rounded border px-1.5 py-px text-[9.5px] font-extrabold whitespace-nowrap ${
                              isPremium
                                ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200'
                                : 'border-amber-400/35 bg-amber-500/[0.10] text-amber-200'
                            }`}
                          >
                            {isPremium
                              ? `+${offer.deltaPct}% 프리미엄`
                              : `시장가 ${offer.deltaPct}%`}
                          </div>
                        </div>
                      </div>

                      <div className="rounded border border-white/[0.06] bg-[#070d16] px-2.5 py-1.5 text-[10.5px] text-slate-300 tabular-nums break-keep">
                        합의 이적료 <strong className="text-white">€{proceeds.grossFeeM}M</strong> · 수수료(-15%){' '}
                        <strong className="text-rose-300">-€{proceeds.commissionFeeM}M</strong> → 실수령{' '}
                        <strong className="text-emerald-300">€{proceeds.netProceedsM}M</strong>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                        <div className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                          예산 변화{' '}
                          <span className="text-slate-300">€{availableCashM}M</span>{' '}
                          <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                          <strong className="text-emerald-300">{formatEuroM(afterCashM)}</strong>
                        </div>
                        <button
                          type="button"
                          disabled={talked.walked}
                          onFocus={() =>
                            onPreviewBudget({
                              deltaM: proceeds.netProceedsM,
                              label: `${player.name} 매각 (실수령)`,
                            })
                          }
                          onBlur={() => onPreviewBudget(null)}
                          onClick={() => {
                            onPreviewBudget(null);
                            onAcceptOffer({
                              playerId: player.id,
                              buyingClub: offer.buyingClub,
                              buyingLeagueId: offer.buyingLeagueId,
                              cashM: offer.offerCashM,
                            });
                          }}
                          className="inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-3 py-1 text-[11.5px] font-extrabold text-emerald-200 hover:border-emerald-300/75 hover:bg-emerald-500/[0.22] hover:text-white whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                        >
                          {talked.walked ? '협상 결렬' : `매각 수락 (실수령 +€${proceeds.netProceedsM}M)`}
                        </button>
                      </div>
                      <PriceTalkPanel
                        talkId={talkId}
                        kind="sale"
                        playerId={player.id}
                        basePriceM={listed.offerCashM}
                        demandTag={listed.demandTag}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Footer Controls: Reject / Close & Instant FA Release */}
            <div className="border-t border-white/[0.07] pt-3 space-y-2">
              {confirmRelease ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2">
                  <span className="text-[11px] font-semibold text-rose-200 break-keep">
                    {state.storyMode
                      ? '즉시 방출 시 자유계약(FA) 풀에 등록됩니다.'
                      : '즉시 방출하면 이번 시즌과 다음 시즌에는 다시 영입할 수 없습니다.'}
                  </span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setConfirmRelease(false)}
                      className="btn-ghost px-2.5 py-1 text-[11px]"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRelease(false);
                        onPreviewBudget(null);
                        onReleasePlayer(player.id);
                      }}
                      className="rounded-md border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[11px] font-extrabold text-rose-100 hover:bg-rose-500/30 whitespace-nowrap cursor-pointer"
                    >
                      방출 확정
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onPreviewBudget(null);
                      onDismiss();
                    }}
                    className="btn-ghost min-h-8 px-3 text-[11.5px] whitespace-nowrap"
                  >
                    {offers.length > 0 ? '오퍼 거절' : '닫기'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(true)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/[0.08] px-2.5 text-[11px] font-bold text-rose-200/90 hover:border-rose-400/55 hover:bg-rose-500/[0.15] whitespace-nowrap cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    자유계약(FA) 즉시 방출
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export type MarketInspectorMode = 'analysis' | 'preview';

export function MarketInspectorModeSwitch({
  mode,
  onChange,
  chemDelta,
}: {
  mode: MarketInspectorMode;
  onChange: (next: MarketInspectorMode) => void;
  chemDelta: number;
}) {
  return (
    <div
      role="tablist"
      aria-label="인스펙터 보기 모드"
      className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-[#080d16] p-0.5"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'analysis'}
        onClick={() => onChange('analysis')}
        className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
          mode === 'analysis'
            ? 'border-white/[0.12] bg-[#182334] text-white'
            : 'border-transparent text-slate-400 hover:text-slate-200'
        }`}
      >
        <BarChart3 className="w-3 h-3 text-sky-400/90 shrink-0" />
        <span>선수 분석 · 1:1 비교</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={mode === 'preview'}
        onClick={() => onChange('preview')}
        className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
          mode === 'preview'
            ? 'border-emerald-400/35 bg-[#152436] text-white'
            : 'border-transparent text-slate-400 hover:text-slate-200'
        }`}
      >
        <Users className="w-3 h-3 text-emerald-400/90 shrink-0" />
        <span>내 스쿼드 · 케미 프리뷰</span>
        {chemDelta !== 0 && (
          <span
            className={`rounded px-1 py-px text-[9px] font-black leading-none ${
              chemDelta > 0
                ? 'bg-emerald-500/25 text-emerald-200'
                : 'bg-rose-500/20 text-rose-200'
            }`}
          >
            {chemDelta > 0 ? `+${chemDelta}` : chemDelta}
          </span>
        )}
      </button>
    </div>
  );
}

export function MarketPreviewSummaryStrip({
  preview,
  managerTraitId,
  previewActive = true,
}: {
  preview: MarketSquadPreviewResult;
  managerTraitId: ManagerTraitId | null;
  previewActive?: boolean;
}) {
  const traitName = managerTraitId
    ? (MANAGER_TRAITS[managerTraitId]?.name ?? '감독 전술')
    : null;

  const ovrTone = !previewActive
    ? 'border-white/[0.08] bg-[#0a1019] text-slate-200'
    : preview.ovrDelta > 0
      ? 'border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200'
      : preview.ovrDelta < 0
        ? 'border-rose-400/30 bg-rose-500/[0.08] text-rose-200'
        : 'border-white/[0.08] bg-[#0a1019] text-slate-300';

  const chemTone = !previewActive
    ? 'border-white/[0.08] bg-[#0a1019] text-slate-200'
    : preview.chemDelta > 0
      ? 'border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200'
      : preview.chemDelta < 0
        ? 'border-rose-400/30 bg-rose-500/[0.08] text-rose-200'
        : 'border-white/[0.08] bg-[#0a1019] text-slate-300';

  const mgrTone = preview.candidateManagerMatch
    ? 'border-amber-400/35 bg-amber-500/[0.12] text-amber-200'
    : 'border-white/[0.08] bg-[#0a1019] text-slate-400';

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0a1019] px-2.5 py-1.5 text-[10.5px] font-bold tabular-nums">
      <span
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 whitespace-nowrap ${ovrTone}`}
      >
        <span className="text-slate-400 font-semibold">선발 OVR</span>
        {previewActive ? (
          <>
            <span>
              {preview.ovrBefore} → {preview.ovrAfter}
            </span>
            {preview.ovrDelta !== 0 && (
              <strong className="font-black">
                {preview.ovrDelta > 0
                  ? `▲+${preview.ovrDelta}`
                  : `▼${preview.ovrDelta}`}
              </strong>
            )}
          </>
        ) : (
          <span>{preview.ovrBefore}</span>
        )}
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 whitespace-nowrap ${chemTone}`}
      >
        <span className="text-slate-400 font-semibold">팀 케미</span>
        {previewActive ? (
          <>
            <span>
              {preview.chemBefore} → {preview.chemAfter}
            </span>
            {preview.chemDelta !== 0 && (
              <strong className="font-black">
                {preview.chemDelta > 0
                  ? `▲+${preview.chemDelta}`
                  : `▼${preview.chemDelta}`}
              </strong>
            )}
          </>
        ) : (
          <span>{preview.chemBefore}</span>
        )}
      </span>

      <span
        title={traitName ? `우리 감독 특성: ${traitName}` : undefined}
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 whitespace-nowrap ${mgrTone}`}
      >
        <span>
          {preview.candidateManagerMatch ? '★ 감독 궁합 일치' : '감독 궁합 불일치'}
        </span>
      </span>
    </div>
  );
}

export interface FormationSynergyPreviewPitchProps {
  candidate: Player;
  formation: FormationId;
  preview: MarketSquadPreviewResult;
  originalStarters?: (Player | null)[];
  originalBench?: (Player | null)[];
  previewActive?: boolean;
  managerTraitId?: ManagerTraitId | null;
  tactic?: TacticId;
  staffCoachId?: StaffCoachId | null;
  adaptationMatches?: Record<string, number> | null;
  hasCustomSlot: boolean;
  onSelectSlot: (slot: MarketPreviewSlotRef) => void;
  onResetSlot: () => void;
  onPickReleasePlayerId?: (playerId: string) => void;
  selectedReleasePlayerId?: string | null;
  activeBenchIndex?: number | null;
  isReleaseBlocked?: (player: Player) => boolean;
  onInspectPlayer?: (player: Player) => void;
  fitToView?: boolean;
}

/**
 * Unified PitchBoard-based Formation & Synergy Link Diff Preview for Transfer Market (Tab 1 & Tab 2)
 * and Always-On Free Agent Market.
 * - Default mode (`previewActive === false`): shows the user's actual current 11 starters & live synergy lines
 *   plus the always-visible 5-player bench strip.
 * - Starter click-to-preview mode (`previewActive === true`): activates virtual candidate swap (`IN`, emerald)
 *   ONLY in the exact clicked starter slot with sleek 1.5~2px added/maintained/removed synergy lines, a slim stat
 *   delta + legend bar, and 1-click return button.
 * - Bench strip clicks NEVER overwrite the 11 starters above: in FA 16/16 release mode they toggle `OUT` (rose)
 *   independently of any starter preview; in standard transfer/open-slot mode they highlight/compare the bench slot only.
 */
export const FormationSynergyPreviewPitch = memo(function FormationSynergyPreviewPitch({
  candidate,
  formation,
  preview,
  originalStarters,
  originalBench,
  previewActive = true,
  managerTraitId = null,
  tactic,
  staffCoachId,
  adaptationMatches,
  hasCustomSlot,
  onSelectSlot,
  onResetSlot,
  onPickReleasePlayerId,
  selectedReleasePlayerId,
  activeBenchIndex = null,
  isReleaseBlocked,
  onInspectPlayer,
  fitToView = true,
}: FormationSynergyPreviewPitchProps) {
  const isShowingPreview = previewActive || !originalStarters;
  const traitName = managerTraitId
    ? (MANAGER_TRAITS[managerTraitId]?.name ?? '감독 전술')
    : null;

  const fitTone =
    !preview.candidateFit
      ? 'border-white/[0.08] bg-white/[0.03] text-slate-300'
      : preview.candidateFit.tier === 'exact'
        ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200'
        : preview.candidateFit.tier === 'secondary'
          ? 'border-sky-400/35 bg-sky-500/[0.12] text-sky-200'
          : preview.candidateFit.tier === 'similar'
            ? 'border-amber-400/35 bg-amber-500/[0.12] text-amber-200'
            : 'border-rose-400/40 bg-rose-500/[0.14] text-rose-200';

  const addedCount = preview.linkDiffs.reduce(
    (sum, d) => sum + d.addedLines.length,
    0,
  );
  const removedCount = preview.linkDiffs.reduce(
    (sum, d) => sum + d.removedLines.length,
    0,
  );

  // Always show the user's real 5 bench players so bench strip never disappears or swaps into candidate
  const realBench = originalBench ?? preview.previewBench;
  const benchCount = realBench.filter(Boolean).length;
  const displayedStarters = isShowingPreview
    ? preview.previewStarters
    : originalStarters!;

  // Highlight a starter designated as OUT in rose on the pitch (never colliding with the emerald IN preview slot)
  const releaseStarterKeySet = (() => {
    if (!selectedReleasePlayerId) return undefined;
    const keys = new Set<string>();
    displayedStarters.forEach((p, idx) => {
      if (p && p.id === selectedReleasePlayerId) {
        keys.add(`starter:${idx}`);
      }
    });
    return keys.size > 0 ? keys : undefined;
  })();

  const statDeltaTiles = [
    {
      label: 'ATT',
      value: formatDecimal1(preview.attAfter),
      deltaText: formatSignedDelta1(preview.attDelta, '—'),
      deltaNum: preview.attDelta,
    },
    {
      label: 'MID',
      value: formatDecimal1(preview.midAfter),
      deltaText: formatSignedDelta1(preview.midDelta, '—'),
      deltaNum: preview.midDelta,
    },
    {
      label: 'DEF',
      value: formatDecimal1(preview.defAfter),
      deltaText: formatSignedDelta1(preview.defDelta, '—'),
      deltaNum: preview.defDelta,
    },
  ];

  const ovrDeltaText = formatSignedInt(preview.ovrDelta, '');
  const chemDeltaText = formatSignedInt(preview.chemDelta, '');

  const replacedStarterReleaseBlocked = Boolean(
    preview.replacedPlayer &&
      (preview.replacedPlayer.isLoanedIn ||
        isReleaseBlocked?.(preview.replacedPlayer)),
  );
  const isReleaseMode = Boolean(onPickReleasePlayerId);

  return (
    <div className="flex flex-col gap-1.5">
      {/* Top Compact Status Bar (shrink-0, 1~2 slim lines): Status/Reset on Left, Starter OVR & Team Chem on Right */}
      <div
        className={`shrink-0 rounded-lg border px-2.5 py-1.5 ${
          isShowingPreview
            ? 'border-emerald-400/30 bg-[#0a131d]'
            : 'border-white/[0.08] bg-[#0a1019]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {!isShowingPreview ? (
              <>
                <span className="inline-flex items-center rounded border border-sky-400/35 bg-sky-500/[0.12] px-1.5 py-px text-[9.5px] font-extrabold text-sky-200 whitespace-nowrap shrink-0">
                  현재 내 포메이션
                </span>
                <span className="text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                  {formation}
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/[0.14] px-1.5 py-px text-[9.5px] font-extrabold text-emerald-200 whitespace-nowrap shrink-0">
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  가상 교체 프리뷰
                </span>
                {(hasCustomSlot || originalStarters) && (
                  <button
                    type="button"
                    onClick={onResetSlot}
                    title="원본 포메이션으로 돌아가기"
                    aria-label="원본 포메이션으로 돌아가기"
                    className="inline-flex items-center gap-0.5 rounded border border-emerald-400/40 bg-emerald-500/[0.10] px-1.5 py-px text-[9.5px] font-extrabold text-emerald-100 hover:bg-emerald-500/[0.22] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                    원본 복귀
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 tabular-nums text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#0d1522] px-1.5 py-px whitespace-nowrap">
              <span className="text-slate-500 font-semibold">선발 OVR</span>
              {isShowingPreview ? (
                <>
                  <span className="text-slate-200">
                    {preview.ovrBefore}→{preview.ovrAfter}
                  </span>
                  {ovrDeltaText && (
                    <strong
                      className={`font-black ${
                        preview.ovrDelta > 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {ovrDeltaText}
                    </strong>
                  )}
                </>
              ) : (
                <span className="text-white">{preview.ovrBefore}</span>
              )}
            </span>

            <span className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#0d1522] px-1.5 py-px whitespace-nowrap">
              <span className="text-slate-500 font-semibold">팀 케미</span>
              {isShowingPreview ? (
                <>
                  <span className="text-slate-200">
                    {preview.chemBefore}→{preview.chemAfter}
                  </span>
                  {chemDeltaText && (
                    <strong
                      className={`font-black ${
                        preview.chemDelta > 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {chemDeltaText}
                    </strong>
                  )}
                </>
              ) : (
                <span className="text-white">{preview.chemBefore}</span>
              )}
            </span>
          </div>
        </div>

        {/* Active Swap Target Detail Line (shown only during starter preview) */}
        {isShowingPreview && (
          <div className="mt-1 pt-1 border-t border-white/[0.06] flex items-center justify-between gap-1.5 text-[10px]">
            <div className="flex items-center gap-1 min-w-0 truncate">
              <span className="rounded border border-emerald-400/40 bg-emerald-500/[0.15] px-1 py-px text-[8.5px] font-black text-emerald-200 shrink-0 whitespace-nowrap">
                IN
              </span>
              {preview.replacedPlayer ? (
                <>
                  <span className="text-slate-400 line-through truncate max-w-[78px]">
                    {preview.replacedPlayer.name}
                  </span>
                  <ArrowRight className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  <span className="font-extrabold text-emerald-200 truncate">
                    {candidate.name}
                  </span>
                </>
              ) : (
                <span className="font-extrabold text-emerald-200 truncate">
                  빈 슬롯 → {candidate.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {preview.candidateFit && (
                <span
                  className={`rounded border px-1.5 py-px text-[9px] font-extrabold whitespace-nowrap tabular-nums ${fitTone}`}
                >
                  {preview.candidateFit.slotLabel}·{preview.candidateFit.label}
                  {preview.candidateFit.penalty < 0
                    ? `(${preview.candidateFit.penalty})`
                    : ''}
                </span>
              )}
              {onPickReleasePlayerId &&
                preview.replacedPlayer &&
                !replacedStarterReleaseBlocked && (
                  <button
                    type="button"
                    onClick={() =>
                      onPickReleasePlayerId(preview.replacedPlayer!.id)
                    }
                    className={`rounded border px-1.5 py-px text-[9px] font-extrabold whitespace-nowrap cursor-pointer ${
                      selectedReleasePlayerId === preview.replacedPlayer.id
                        ? 'border-rose-400/65 bg-rose-500/25 text-rose-100'
                        : 'border-white/[0.12] bg-white/[0.04] text-slate-200 hover:border-rose-400/50 hover:text-rose-200'
                    }`}
                  >
                    {selectedReleasePlayerId === preview.replacedPlayer.id
                      ? '방출 OUT'
                      : '이 선발 선수 방출 지정'}
                  </button>
                )}
            </div>
          </div>
        )}
      </div>

      {/* Center Formation Pitch (natural aspect-[4/3.6], fills right pane cleanly without squashing) */}
      <div className="w-full flex items-center justify-center">
        <PitchBoard
          formation={formation}
          starters={displayedStarters}
          bench={realBench}
          chemistry={
            isShowingPreview ? preview.afterChemistry : preview.beforeChemistry
          }
          managerTraitId={managerTraitId}
          tactic={tactic}
          staffCoachId={staffCoachId}
          adaptationMatches={adaptationMatches ?? undefined}
          selectedSlotKeys={releaseStarterKeySet}
          selectedTone="rose"
          previewSlot={isShowingPreview ? preview.targetSlot : null}
          previewBadgeLabel="IN"
          previewLinkDiffs={isShowingPreview ? preview.linkDiffs : undefined}
          onSlotClick={(area, index) => onSelectSlot({ area, index })}
          onInspectPlayer={onInspectPlayer ? (p) => onInspectPlayer(p) : undefined}
          compact={false}
          fitToView={fitToView}
          hideTopHeader
          showBench={!fitToView}
          showChemBreakdown={false}
          showChemLegend={false}
          showManagerFitStrip={false}
          showStaffCoachBadge={false}
        />
      </div>

      {/* Bottom Compact Summary Strip + Always-Visible 5-Player Bench Strip (shrink-0) */}
      <div className="shrink-0 space-y-1.5">
        {/* Slim Guide OR Active Preview Legend + Stat Delta Bar */}
        {isShowingPreview ? (
          <div className="rounded-md border border-emerald-400/25 bg-[#0a131d] px-2 py-1.5 space-y-1 tabular-nums">
            <div className="flex items-center justify-between gap-1.5 text-[9.5px]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-300 whitespace-nowrap">
                  <span className="h-[2px] w-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-amber-400" />
                  신규{addedCount > 0 ? ` +${addedCount}` : ''}
                </span>
                <span
                  title="성골 유대 (백금선): 아카데미 동기 · 감독 궁합 동조 · 베테랑 멘토(29세+ & OVR 86+)"
                  className="inline-flex items-center gap-1 font-bold text-slate-100 whitespace-nowrap"
                >
                  <span className="h-[2px] w-2.5 rounded-full bg-[#F1F5F9] ring-1 ring-slate-200/60" />
                  성골
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-300 whitespace-nowrap">
                  <span className="h-[2px] w-2 rounded-full bg-sky-400/85" />
                  유지
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-rose-300 whitespace-nowrap">
                  <span className="w-2 border-t border-dashed border-rose-400" />
                  해제{removedCount > 0 ? ` -${removedCount}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={onResetSlot}
                className="inline-flex items-center gap-0.5 rounded border border-emerald-400/40 bg-emerald-500/[0.12] px-1.5 py-px text-[9px] font-extrabold text-emerald-100 hover:bg-emerald-500/[0.24] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                원본 포메이션으로 돌아가기
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 text-center border-t border-white/[0.06] pt-1">
              {statDeltaTiles.map((tile) => (
                <div
                  key={tile.label}
                  className="min-w-0 overflow-hidden rounded border border-white/[0.06] bg-[#0a1019] px-1 py-0.5 flex items-baseline justify-center gap-1"
                >
                  <span className="text-[8.5px] font-bold text-slate-500">
                    {tile.label}
                  </span>
                  <span className="text-[10px] font-black text-white">
                    {tile.value}
                  </span>
                  <span
                    className={`text-[8.5px] font-extrabold ${
                      tile.deltaNum > 0
                        ? 'text-emerald-300'
                        : tile.deltaNum < 0
                          ? 'text-rose-300'
                          : 'text-slate-500'
                    }`}
                  >
                    {tile.deltaText}
                  </span>
                </div>
              ))}
              <div
                title={traitName ? `우리 감독 특성: ${traitName}` : undefined}
                className={`min-w-0 overflow-hidden rounded border px-1 py-0.5 flex items-baseline justify-center gap-0.5 ${
                  preview.candidateManagerMatch
                    ? 'border-amber-400/35 bg-amber-500/[0.10]'
                    : 'border-white/[0.06] bg-[#0a1019]'
                }`}
              >
                <span className="text-[8.5px] font-bold text-slate-500">궁합</span>
                <span
                  className={`truncate text-[9.5px] font-black ${
                    preview.candidateManagerMatch
                      ? 'text-amber-200'
                      : 'text-slate-400'
                  }`}
                >
                  {preview.candidateManagerMatch ? '★일치' : '일반'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-white/[0.07] bg-[#0a1019] px-2 py-1 text-[9.5px] text-slate-400 tabular-nums">
            <span className="truncate text-[10px] text-slate-300">
              피치에서 내 선수를 고르면 교체 프리뷰
            </span>
            <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-[9px]">
              <span className="inline-flex items-center gap-0.5 text-emerald-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                구단
              </span>
              <span
                title="성골 유대 (백금선): 아카데미 동기 · 감독 궁합 동조 · 베테랑 멘토(29세+ & OVR 86+)"
                className="inline-flex items-center gap-0.5 text-slate-100 whitespace-nowrap"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#F1F5F9] ring-1 ring-slate-200/70" />
                성골
              </span>
              <span className="inline-flex items-center gap-0.5 text-sky-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                국적
              </span>
              <span className="inline-flex items-center gap-0.5 text-amber-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                스타일
              </span>
              <span className="inline-flex items-center gap-0.5 text-purple-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                {ELITE_PAIR_MIN_OVR}+
              </span>
            </div>
          </div>
        )}

        {/* Always-Visible 5-Player Bench Strip (NEVER alters starters above) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 px-0.5 text-[9.5px] tabular-nums">
            <span className="font-extrabold text-slate-300 whitespace-nowrap">
              벤치 ({benchCount}/5)
            </span>
            <span className="text-[9px] text-slate-400 truncate">
              {isReleaseMode
                ? '벤치 선택: 방출(OUT) 지정 · 피치 선택: 선발 시너지 프리뷰'
                : '피치 선수 선택: 해당 자리 선발 프리뷰 · 다시 누르면 해제'}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1 tabular-nums">
            {Array.from({ length: 5 }, (_, idx) => {
              const bp = realBench[idx] ?? null;
              const isReleaseOut = Boolean(
                isReleaseMode &&
                  bp &&
                  selectedReleasePlayerId &&
                  bp.id === selectedReleasePlayerId,
              );
              const isBenchCompareActive =
                !isReleaseMode && activeBenchIndex === idx;
              const isLockedBench = Boolean(
                isReleaseMode &&
                  bp &&
                  (bp.isLoanedIn || isReleaseBlocked?.(bp)),
              );
              const isEmptyInReleaseMode = isReleaseMode && !bp;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (isLockedBench || isEmptyInReleaseMode) return;
                    onSelectSlot({ area: 'bench', index: idx });
                  }}
                  onContextMenu={(e) => {
                    if (bp && onInspectPlayer) {
                      e.preventDefault();
                      onInspectPlayer(bp);
                    }
                  }}
                  title={
                    bp
                      ? isLockedBench
                        ? `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) — 방출 불가(유일 GK/임대)`
                        : isReleaseMode
                          ? isReleaseOut
                            ? `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) — 방출(OUT) 지정됨 · 다시 누르면 해제`
                            : `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) — 선택 시 방출(OUT) 지정`
                          : `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) — 선택 시 벤치 자원 비교 (다시 누르면 해제)`
                      : isReleaseMode
                        ? `벤치 #${idx + 1} 빈 슬롯`
                        : `벤치 #${idx + 1} 빈 슬롯 — 선택 시 벤치 합류 비교 (다시 누르면 해제)`
                  }
                  className={`relative min-w-0 rounded border px-1 py-1 text-center transition-colors ${
                    isReleaseOut
                      ? 'border-rose-400/90 bg-rose-500/[0.20] ring-1 ring-rose-400/55 cursor-pointer'
                      : isLockedBench
                        ? 'border-white/[0.06] bg-[#080d16]/80 opacity-65 cursor-not-allowed'
                        : isEmptyInReleaseMode
                          ? 'border-white/[0.05] bg-[#080d16]/60 opacity-60 cursor-default'
                          : isBenchCompareActive
                            ? 'border-sky-400/80 bg-sky-500/[0.16] ring-1 ring-sky-400/45 cursor-pointer'
                            : isReleaseMode
                              ? 'border-white/[0.08] bg-[#0a1019] hover:border-rose-400/55 hover:bg-rose-500/[0.10] cursor-pointer'
                              : 'border-white/[0.08] bg-[#0a1019] hover:border-sky-400/45 hover:bg-[#111b2a] cursor-pointer'
                  }`}
                >
                  {isReleaseOut && (
                    <span className="absolute -top-1.5 -right-1 rounded border border-rose-300/85 bg-rose-600 px-1 py-px text-[7.5px] font-black leading-none text-white shadow-sm">
                      OUT
                    </span>
                  )}
                  {!isReleaseOut && isLockedBench && (
                    <span className="absolute -top-1 -right-0.5 text-[8px] leading-none text-amber-300/90">
                      🔒
                    </span>
                  )}
                  {!isReleaseMode && isBenchCompareActive && (
                    <span className="absolute -top-1.5 -right-1 rounded border border-sky-300/80 bg-sky-500 px-1 py-px text-[7.5px] font-black leading-none text-slate-950 shadow-sm">
                      벤치
                    </span>
                  )}

                  {bp ? (
                    <>
                      <div className="flex items-center justify-center gap-0.5 leading-none">
                        <span
                          className={`text-[8px] font-bold ${
                            isReleaseOut
                              ? 'text-rose-200'
                              : isBenchCompareActive
                                ? 'text-sky-200'
                                : 'text-slate-400'
                          }`}
                        >
                          {bp.mainPositions[0] ?? bp.position}
                        </span>
                        <span className="font-display text-[10px] font-black text-white">
                          {bp.ovr}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 truncate text-[8.5px] font-semibold leading-tight ${
                          isReleaseOut
                            ? 'text-rose-100'
                            : isBenchCompareActive
                              ? 'text-sky-100'
                              : 'text-slate-300'
                        }`}
                      >
                        {bp.name}
                      </div>
                    </>
                  ) : (
                    <div className="py-1 text-[8.5px] font-semibold text-slate-500">
                      벤치 {idx + 1}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Non-release mode: Bench-only resource comparison strip (starters above stay 100% untouched) */}
          {!isReleaseMode &&
            activeBenchIndex !== null &&
            activeBenchIndex >= 0 &&
            activeBenchIndex < 5 &&
            (() => {
              const targetBench = realBench[activeBenchIndex] ?? null;
              const benchOvrDelta = targetBench
                ? candidate.ovr - targetBench.ovr
                : null;
              return (
                <div className="flex items-center justify-between gap-1.5 rounded-md border border-sky-400/30 bg-sky-500/[0.08] px-2 py-1 text-[9.5px] tabular-nums">
                  <div className="flex items-center gap-1 min-w-0 truncate">
                    <span className="rounded border border-sky-400/45 bg-sky-500/[0.18] px-1 py-px text-[8.5px] font-black text-sky-200 shrink-0 whitespace-nowrap">
                      벤치 비교
                    </span>
                    {targetBench ? (
                      <>
                        <span className="text-slate-400 truncate max-w-[74px]">
                          {targetBench.name} ({targetBench.ovr})
                        </span>
                        <ArrowRight className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                        <span className="font-extrabold text-sky-100 truncate">
                          {candidate.name} ({candidate.ovr})
                        </span>
                        {benchOvrDelta !== null && (
                          <span
                            className={`font-black shrink-0 ${
                              benchOvrDelta > 0
                                ? 'text-emerald-300'
                                : benchOvrDelta < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-300'
                            }`}
                          >
                            {benchOvrDelta > 0
                              ? `+${benchOvrDelta}`
                              : benchOvrDelta === 0
                                ? '±0'
                                : benchOvrDelta}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="font-extrabold text-sky-100 truncate">
                        벤치 #{activeBenchIndex + 1} 빈 슬롯 → {candidate.name} (OVR{' '}
                        {candidate.ovr})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSlot({ area: 'bench', index: activeBenchIndex })
                    }
                    className="inline-flex items-center gap-0.5 rounded border border-sky-400/35 bg-sky-500/[0.12] px-1.5 py-px text-[8.5px] font-bold text-sky-200 hover:bg-sky-500/[0.22] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    해제
                    <X className="w-2.5 h-2.5 shrink-0" />
                  </button>
                </div>
              );
            })()}
        </div>
      </div>
    </div>
  );
});

export const MarketSquadChemPreviewPanel = FormationSynergyPreviewPitch;



