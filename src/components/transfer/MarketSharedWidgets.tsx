import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FastForward,
  Lock,
  Radio,
  RotateCcw,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { formatFormationShort } from '../../data/formations';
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
import { formatDecimal1, formatEuroM, formatSignedDelta1, formatSignedEuroM, formatSignedInt } from '../../utils/numberFormat';
import { benchNameSizeClass, squadCardNames } from '../../utils/playerShortName';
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
            className={`rounded bg-canvas ${
              dense ? 'px-1.5 py-1' : 'px-2 py-1.5'
            } space-y-1`}
          >
            <div className="flex items-baseline justify-between gap-1 tabular-nums">
              <span className="text-[11px] font-bold text-slate-500">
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
          : 'border-line bg-white/[0.02] text-slate-400';

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px] font-semibold tabular-nums ${toneClass}`}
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
          : 'border-line bg-white/[0.03] text-slate-300';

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
    <div className="rounded-lg border border-line bg-canvas p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
          내 선수와 비교
        </span>
        <span
          className={`rounded border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap ${verdictPill}`}
        >
          {comparison.verdict === 'upgrade'
            ? `OVR +${comparison.delta}`
            : comparison.verdict === 'even'
              ? 'OVR 같음'
              : comparison.verdict === 'fill'
                ? '빈자리'
                : `OVR ${comparison.delta}`}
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
              className="flex-1 min-w-0 min-h-9 rounded-md border border-line bg-raised px-2 py-1 text-[11px] font-semibold text-slate-200 focus:border-emerald-400/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              <option value="__AUTO__">
                자동 (같은 자리 주전)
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
                title="자동으로 고른 선수로 돌아가기"
                className="min-h-9 rounded-md border border-line bg-raised px-2.5 text-[11px] font-bold text-slate-400 hover:text-white whitespace-nowrap cursor-pointer"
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
                    className={`min-h-8 rounded border px-2 text-[11px] font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'border-emerald-400/50 bg-emerald-500/[0.14] text-emerald-100'
                        : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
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
          <div className="flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-2 text-xs">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">비교하는 선수</div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-extrabold text-slate-400 shrink-0">
                  {comparison.comparePosLabel}
                </span>
                <span className="font-bold text-slate-200 break-keep">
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
                className="rounded bg-panel px-2 py-1.5 text-center"
              >
                <div className="text-[11px] font-bold text-slate-500">{row.label}</div>
                <div className="mt-0.5 text-xs font-black text-white leading-none">
                  {row.val}
                </div>
                <div
                  className={`mt-1 text-[11px] font-extrabold leading-none ${
                    row.delta > 0
                      ? 'text-emerald-300'
                      : row.delta < 0
                        ? 'text-rose-300/85'
                        : 'text-slate-500'
                  }`}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta === 0 ? '±0' : row.delta}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="text-[11px] text-slate-400">
          이 자리에 주전이 없습니다. 데려오면 바로 주전감입니다.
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
      <div className="rounded-xl border border-line bg-raised p-6 text-center space-y-2.5">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-canvas">
          <Radio className="w-4 h-4 text-emerald-400/80" />
        </div>
        <div className="text-sm font-extrabold text-white break-keep">
          매각할 선수를 고르세요
        </div>
        <p className="text-xs text-slate-400 leading-relaxed break-keep max-w-xs mx-auto">
          명단에서 <strong className="text-slate-200">[제안 받기]</strong>를 누르면 관심 있는 구단이 값을 부릅니다. 선수마다 시장당 한 번입니다.
        </p>
      </div>
    );
  }

  const scanLabel =
    progressPct < 52
      ? '관심 구단을 찾는 중...'
      : '구단들의 답을 기다리는 중...';

  return (
    <div className="relative overflow-hidden rounded-xl border border-line-strong bg-raised text-slate-100">
      {/* 2px top accent */}
      <div className="h-[2px] w-full bg-emerald-400/70" />

      {/* Player Dossier Header */}
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5 bg-panel">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-px text-[11px] font-black whitespace-nowrap ${MARKET_POS_CHIP_CLASS[player.position]}`}
            >
              {player.mainPositions[0] ?? player.position}
            </span>
            {roleLabel && (
              <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                {roleLabel}
              </span>
            )}
            <CountryFlagSvg code={player.nationalityCode} size="xs" />
            <button
              type="button"
              onClick={() => onInspectPlayer(player)}
              className="tap-pad text-sm font-black text-white break-keep leading-snug hover:underline underline-offset-2 cursor-pointer text-left"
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
              시장가 <strong className="text-slate-200">€{marketValueM}M</strong>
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
            <div className="text-[11px] font-bold text-slate-500 mt-0.5">OVR</div>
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
                  ? '임대로 온 선수라 내보낼 수 없습니다'
                  : isSoleGk
                    ? '하나뿐인 골키퍼라 내보낼 수 없습니다'
                    : '지금은 내보낼 수 없습니다'}
              </div>
              <p className="text-[11px] text-amber-200/80">
                {blockReason ??
                  (isLoanedIn
                    ? '시즌이 끝나면 원래 구단으로 돌아갑니다.'
                    : '골키퍼는 최소 1명 있어야 합니다.')}
              </p>
            </div>
          </div>
        ) : phase === 'scanning' ? (
          <button
            type="button"
            onClick={() => triggerStaggeredReveal(offers.length, false)}
            className="w-full rounded-lg border border-line bg-canvas px-4 py-6 text-center space-y-3.5 cursor-pointer hover:border-emerald-400/30 transition-colors"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/[0.09]">
              <Radio className="w-4 h-4 text-emerald-300 animate-pulse" />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-extrabold text-white break-keep">
                {scanLabel}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                시장가 €{marketValueM}M 기준
              </div>
            </div>

            <div className="mx-auto w-full max-w-xs space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-emerald-400/80 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 tabular-nums">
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
                    ? `도착한 제안 (${offers.length}건)`
                    : '관심 구단 없음'}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                자금 €{availableCashM}M
              </span>
            </div>

            {offers.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-lg bg-canvas p-3.5 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-200 break-keep">
                    이번 시장에는 온 제안이 없습니다
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed break-keep">
                    {noBidReason ??
                      '이 포지션을 찾는 구단이 없었습니다.'}
                  </p>
                  <div className="pt-1 text-[11px] text-slate-500 break-keep">
                    제안은 선수마다 시장당 한 번만 받을 수 있습니다.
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
                        label: `${player.name} 급매 (실수령)`,
                      })
                    }
                    onMouseLeave={() => onPreviewBudget(null)}
                    className="relative overflow-hidden rounded-lg border border-amber-400/40 bg-raised p-3 space-y-2.5"
                  >
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-amber-400/80" />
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
                            <span className="rounded border border-amber-400/45 bg-amber-500/[0.15] px-1.5 py-px text-[11px] font-black text-amber-200 whitespace-nowrap">
                              급매 · 1회
                            </span>
                            <span className="text-xs font-black text-white break-keep">
                              {quickSaleOffer.buyingClub.name}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">
                              {quickSaleOffer.leagueLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300 leading-snug break-keep">
                            {quickSaleOffer.pitch}
                          </p>
                          {quickSaleOffer.depreciationReason && (
                            <p className="mt-0.5 text-[11px] text-rose-300/90 leading-snug break-keep">
                              {quickSaleOffer.depreciationReason}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-display text-lg font-black text-amber-300 leading-none">
                          {formatSignedEuroM(quickProceeds.netProceedsM)}
                        </div>
                        <div className="mt-1 text-[11px] font-bold text-slate-400">
                          실수령
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                      <div className="text-[11px] leading-relaxed text-slate-400 tabular-nums whitespace-nowrap">
                        <div>
                          이적료 €{quickProceeds.grossFeeM}M, 수수료 15%{' '}
                          <span className="text-rose-300">{formatSignedEuroM(-quickProceeds.commissionFeeM)}</span>
                        </div>
                        자금{' '}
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
                        data-sfx="coin"
                        className="inline-flex min-h-9 items-center justify-center rounded-md border border-amber-400/55 bg-amber-500/[0.18] px-3 py-1 text-[11.5px] font-extrabold text-amber-100 hover:border-amber-300/80 hover:bg-amber-500/[0.28] hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                      >
                        급매로 팔기
                      </button>
                    </div>
                  </div>
                  );
                })() : player.ovr < 77 ? (
                  <p className="px-1 text-[11px] text-slate-400 break-keep leading-relaxed">
                    OVR 76 이하 선수는 급매할 수 없습니다. 남기거나 아래에서 방출(€0)해 자리를 비우세요.
                  </p>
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
                  // the listed % is only true until the first haggle, so it follows the price on the card
                  const deltaPct =
                    marketValueM > 0
                      ? Math.round((offer.offerCashM / marketValueM - 1) * 100)
                      : offer.deltaPct;
                  const isPremium = deltaPct >= 0;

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
                      className="market-offer-in relative overflow-hidden rounded-lg border border-line bg-canvas p-3 space-y-2.5 hover:border-emerald-400/35 transition-colors"
                    >
                      <div
                        className={`absolute inset-x-0 top-0 h-[2px] ${
                          deltaPct >= 10
                            ? 'bg-amber-400/80'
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
                              <span className="text-xs sm:text-[13px] font-black text-white break-keep leading-snug">
                                {offer.buyingClub.name}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                                {offer.leagueLabel}
                              </span>
                              {offer.demandTag && (
                                <span className="rounded border border-sky-400/30 bg-sky-500/[0.10] px-1.5 py-px text-[11px] font-extrabold text-sky-200 whitespace-nowrap">
                                  {offer.demandTag}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug break-keep">
                              &ldquo;{offer.pitch.replace(`€${listed.offerCashM}M`, `€${offer.offerCashM}M`)}&rdquo;
                            </p>
                            {offer.depreciationReason && (
                              <p className="mt-0.5 text-[11px] text-rose-300/90 leading-snug break-keep">
                                {offer.depreciationReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-display text-lg font-black text-emerald-300 leading-none">
                            {formatSignedEuroM(proceeds.netProceedsM)}
                          </div>
                          <div
                            className={`mt-1 inline-block rounded border px-1.5 py-px text-[11px] font-extrabold whitespace-nowrap ${
                              isPremium
                                ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200'
                                : 'border-amber-400/35 bg-amber-500/[0.10] text-amber-200'
                            }`}
                          >
                            {isPremium
                              ? `시장가 +${deltaPct}%`
                              : `시장가 ${deltaPct}%`}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                        <div className="text-[11px] leading-relaxed text-slate-400 tabular-nums whitespace-nowrap">
                          <div>
                            이적료 €{proceeds.grossFeeM}M, 수수료 15%{' '}
                            <span className="text-rose-300">{formatSignedEuroM(-proceeds.commissionFeeM)}</span>
                          </div>
                          자금{' '}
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
                          data-sfx="coin"
                          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-3 py-1 text-[11.5px] font-extrabold text-emerald-200 hover:border-emerald-300/75 hover:bg-emerald-500/[0.22] hover:text-white whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                        >
                          {talked.walked ? '협상 결렬' : `매각 수락 · ${formatSignedEuroM(proceeds.netProceedsM)}`}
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
            <div className="border-t border-line pt-3 space-y-2">
              {confirmRelease ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2">
                  <span className="text-[11px] font-semibold text-rose-200 break-keep">
                    {state.storyMode
                      ? '방출하면 바로 FA가 됩니다.'
                      : '방출하면 다른 구단으로 갑니다. 다시 데려오려면 제값을 내야 합니다.'}
                  </span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setConfirmRelease(false)}
                      className="btn-ghost min-h-9 px-3 text-[11px]"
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
                      data-sfx="confirm"
                      className="min-h-9 rounded-md border border-rose-400/50 bg-rose-500/20 px-3 text-[11px] font-extrabold text-rose-100 hover:bg-rose-500/30 whitespace-nowrap cursor-pointer"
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
                    className="btn-ghost min-h-9 px-3 text-[11.5px] whitespace-nowrap"
                  >
                    {offers.length > 0 ? '제안 거절' : '닫기'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(true)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/[0.08] px-2.5 text-[11px] font-bold text-rose-200/90 hover:border-rose-400/55 hover:bg-rose-500/[0.15] whitespace-nowrap cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    방출 (€0)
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
      aria-label="선수 정보 보기"
      className="grid grid-cols-2 gap-1 rounded-lg bg-canvas p-0.5"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'analysis'}
        onClick={() => onChange('analysis')}
        className={`flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
          mode === 'analysis'
            ? 'bg-hover text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <BarChart3 className="w-3 h-3 text-sky-400/90 shrink-0" />
        <span>능력치 비교</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={mode === 'preview'}
        onClick={() => onChange('preview')}
        className={`flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
          mode === 'preview'
            ? 'bg-hover text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <Users className="w-3 h-3 text-emerald-400/90 shrink-0" />
        <span>교체 미리보기</span>
        {chemDelta !== 0 && (
          <span
            className={`rounded px-1 py-px text-[11px] font-black leading-none ${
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

  const deltaTone = (delta: number) =>
    !previewActive || delta === 0
      ? 'text-slate-200'
      : delta > 0
        ? 'text-emerald-300'
        : 'text-rose-300';

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-canvas px-2.5 py-2 text-[11px] font-bold tabular-nums">
      <span
        className={`inline-flex items-center gap-1 whitespace-nowrap ${deltaTone(preview.starterOvrDelta)}`}
      >
        <span className="text-slate-400 font-semibold">선발 OVR</span>
        {previewActive ? (
          <>
            <span>
              {formatDecimal1(preview.starterOvrBefore)} → {formatDecimal1(preview.starterOvrAfter)}
            </span>
            {preview.starterOvrDelta !== 0 && (
              <strong className="font-black">{formatSignedDelta1(preview.starterOvrDelta, '')}</strong>
            )}
          </>
        ) : (
          <span>{formatDecimal1(preview.starterOvrBefore)}</span>
        )}
      </span>

      <span
        className={`inline-flex items-center gap-1 whitespace-nowrap ${deltaTone(preview.chemDelta)}`}
      >
        <span className="text-slate-400 font-semibold">팀 케미</span>
        {previewActive ? (
          <>
            <span>
              {preview.chemBefore} → {preview.chemAfter}
            </span>
            {preview.chemDelta !== 0 && (
              <strong className="font-black">
                {preview.chemDelta > 0 ? `+${preview.chemDelta}` : preview.chemDelta}
              </strong>
            )}
          </>
        ) : (
          <span>{preview.chemBefore}</span>
        )}
      </span>

      <span
        title={traitName ? `감독 특성: ${traitName}` : undefined}
        className={`whitespace-nowrap ${preview.candidateManagerMatch ? 'text-amber-200' : 'text-slate-400'}`}
      >
        {preview.candidateManagerMatch ? '★ 감독 궁합' : '감독 궁합 없음'}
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
      ? 'border-line bg-white/[0.03] text-slate-300'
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
  const cardName = squadCardNames(
    [...displayedStarters, ...realBench, preview.replacedPlayer, candidate].map((p) => p?.name),
  );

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

  const ovrDeltaText = formatSignedDelta1(preview.starterOvrDelta, '');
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
            ? 'border-emerald-400/30 bg-canvas'
            : 'border-line bg-canvas'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {!isShowingPreview ? (
              <>
                <span className="text-[11px] font-extrabold text-slate-200 whitespace-nowrap shrink-0">
                  현재 내 포메이션
                </span>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                  {formatFormationShort(formation)}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-extrabold text-emerald-200 whitespace-nowrap shrink-0">
                  교체 미리보기
                </span>
                {(hasCustomSlot || originalStarters) && (
                  <button
                    type="button"
                    onClick={onResetSlot}
                    title="원본 포메이션으로 돌아가기"
                    aria-label="원본 포메이션으로 돌아가기"
                    className="hit-40 inline-flex min-h-7 items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/[0.10] px-2 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/[0.22] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                    되돌리기
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0 tabular-nums text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="text-slate-500 font-semibold">선발 OVR</span>
              {isShowingPreview ? (
                <>
                  <span className="text-slate-200">
                    {formatDecimal1(preview.starterOvrBefore)}→{formatDecimal1(preview.starterOvrAfter)}
                  </span>
                  {ovrDeltaText && (
                    <strong
                      className={`font-black ${
                        preview.starterOvrDelta > 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {ovrDeltaText}
                    </strong>
                  )}
                </>
              ) : (
                <span className="text-white">{formatDecimal1(preview.starterOvrBefore)}</span>
              )}
            </span>

            <span className="inline-flex items-center gap-1 whitespace-nowrap">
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
          <div className="mt-1 pt-1 border-t border-line flex items-center justify-between gap-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0">
              <span className="rounded border border-emerald-400/40 bg-emerald-500/[0.15] px-1 py-px text-[11px] font-black text-emerald-200 shrink-0 whitespace-nowrap">
                IN
              </span>
              {preview.replacedPlayer ? (
                <>
                  <span title={preview.replacedPlayer.name} className="text-slate-400 line-through">
                    {cardName(preview.replacedPlayer.name)}
                  </span>
                  <ArrowRight className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  <span title={candidate.name} className="font-extrabold text-emerald-200">
                    {cardName(candidate.name)}
                  </span>
                </>
              ) : (
                <span className="font-extrabold text-emerald-200 break-keep">
                  빈자리 → {candidate.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {preview.candidateFit && (
                <span
                  className={`rounded border px-1.5 py-px text-[11px] font-extrabold whitespace-nowrap tabular-nums ${fitTone}`}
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
                    className={`hit-40 min-h-7 rounded border px-2 text-[11px] font-extrabold whitespace-nowrap cursor-pointer ${
                      selectedReleasePlayerId === preview.replacedPlayer.id
                        ? 'border-rose-400/65 bg-rose-500/25 text-rose-100'
                        : 'border-line-strong bg-white/[0.04] text-slate-200 hover:border-rose-400/50 hover:text-rose-200'
                    }`}
                  >
                    {selectedReleasePlayerId === preview.replacedPlayer.id
                      ? '방출 대상'
                      : '이 선수 방출'}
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
          <div className="rounded-md bg-canvas px-2 py-1.5 space-y-1 tabular-nums">
            <div className="flex items-center justify-between gap-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-300 whitespace-nowrap">
                  <span className="h-[2px] w-2.5 rounded-full bg-emerald-400" />
                  새 연결{addedCount > 0 ? ` +${addedCount}` : ''}
                </span>
                <span
                  title="성골 유스가 아카데미 동기, 감독 궁합이 같은 선수, 29세 이상 OVR 86+ 선배와 이어진 선"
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
                  끊김{removedCount > 0 ? ` -${removedCount}` : ''}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-1 text-center border-t border-line pt-1">
              {statDeltaTiles.map((tile) => (
                <div
                  key={tile.label}
                  className="min-w-0 overflow-hidden px-1 py-0.5 flex items-baseline justify-center gap-1"
                >
                  <span className="text-[11px] font-bold text-slate-500">
                    {tile.label}
                  </span>
                  <span className="text-[11px] font-black text-white">
                    {tile.value}
                  </span>
                  <span
                    className={`text-[11px] font-extrabold ${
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
                title={traitName ? `감독 특성: ${traitName}` : undefined}
                className="min-w-0 overflow-hidden px-1 py-0.5 flex items-baseline justify-center gap-0.5"
              >
                <span className="text-[11px] font-bold text-slate-500">궁합</span>
                <span
                  className={`break-keep text-[11px] font-black ${
                    preview.candidateManagerMatch
                      ? 'text-amber-200'
                      : 'text-slate-400'
                  }`}
                >
                  {preview.candidateManagerMatch ? '★' : '없음'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md bg-canvas px-2 py-1.5 text-[11px] text-slate-400 tabular-nums">
            <span className="break-keep text-[11px] text-slate-300">
              피치에서 내 선수를 고르면 교체 미리보기
            </span>
            <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-[11px]">
              <span className="inline-flex items-center gap-0.5 text-emerald-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                구단
              </span>
              <span
                title="성골 유스가 아카데미 동기, 감독 궁합이 같은 선수, 29세 이상 OVR 86+ 선배와 이어진 선"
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

        {/* Always-visible bench strip: every bench seat the squad has (NEVER alters starters above) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 px-0.5 text-[11px] tabular-nums">
            <span className="font-extrabold text-slate-300 whitespace-nowrap">
              벤치 ({benchCount}/{realBench.length})
            </span>
            <span className="text-[11px] text-slate-400 break-keep">
              {isReleaseMode
                ? '벤치에서 고르면 방출 대상'
                : '한 번 더 누르면 취소'}
            </span>
          </div>

          <div
            className={`grid gap-1 tabular-nums ${
              realBench.length > 5 ? 'grid-cols-6' : 'grid-cols-5'
            }`}
          >
            {realBench.map((benchPlayer, idx) => {
              const bp = benchPlayer ?? null;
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
                        ? `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) · 방출할 수 없는 선수`
                        : isReleaseMode
                          ? isReleaseOut
                            ? `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) · 방출 대상, 다시 누르면 취소`
                            : `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) · 누르면 방출 대상`
                          : `벤치 #${idx + 1} · ${bp.name} (${bp.mainPositions[0] ?? bp.position} ${bp.ovr}) · 누르면 비교`
                      : isReleaseMode
                        ? `벤치 #${idx + 1} 빈자리`
                        : `벤치 #${idx + 1} 빈자리`
                  }
                  className={`relative min-w-0 rounded border px-0.5 py-1 text-center transition-colors pointer-coarse:min-h-9 sm:px-1 ${
                    isReleaseOut
                      ? 'border-rose-400/90 bg-rose-500/[0.20] ring-1 ring-rose-400/55 cursor-pointer'
                      : isLockedBench
                        ? 'border-line bg-canvas/80 opacity-65 cursor-not-allowed'
                        : isEmptyInReleaseMode
                          ? 'border-line bg-canvas/60 opacity-60 cursor-default'
                          : isBenchCompareActive
                            ? 'border-sky-400/80 bg-sky-500/[0.16] ring-1 ring-sky-400/45 cursor-pointer'
                            : isReleaseMode
                              ? 'border-line bg-canvas hover:border-rose-400/55 hover:bg-rose-500/[0.10] cursor-pointer'
                              : 'border-line bg-canvas hover:border-sky-400/45 hover:bg-raised cursor-pointer'
                  }`}
                >
                  {!isReleaseOut && isLockedBench && (
                    <Lock
                      aria-hidden="true"
                      className="absolute -top-1 -right-0.5 h-2.5 w-2.5 text-amber-300/90"
                    />
                  )}

                  {bp ? (
                    <>
                      <div className="flex items-center justify-center gap-0.5 leading-none">
                        {/* the OUT mark stands where the position was, so it never lies over the OVR */}
                        <span
                          className={`text-[11px] font-bold ${
                            isReleaseOut
                              ? 'rounded-sm bg-rose-600 px-1 text-white'
                              : isBenchCompareActive
                                ? 'text-sky-200'
                                : 'text-slate-400'
                          }`}
                        >
                          {isReleaseOut ? 'OUT' : (bp.mainPositions[0] ?? bp.position)}
                        </span>
                        <span className="font-display text-[11px] font-black text-white">
                          {bp.ovr}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 break-keep [overflow-wrap:anywhere] font-semibold leading-tight ${benchNameSizeClass(cardName(bp.name))} ${
                          isReleaseOut
                            ? 'text-rose-100'
                            : isBenchCompareActive
                              ? 'text-sky-100'
                              : 'text-slate-300'
                        }`}
                      >
                        {cardName(bp.name)}
                      </div>
                    </>
                  ) : (
                    <div className="py-1 text-[11px] font-semibold text-slate-500">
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
            activeBenchIndex < realBench.length &&
            (() => {
              const targetBench = realBench[activeBenchIndex] ?? null;
              const benchOvrDelta = targetBench
                ? candidate.ovr - targetBench.ovr
                : null;
              return (
                <div className="flex items-center justify-between gap-1.5 rounded-md bg-sky-500/[0.10] px-2 py-1 text-[11px] tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 min-w-0">
                    <span className="text-[11px] font-black text-sky-200 shrink-0 whitespace-nowrap">
                      벤치 비교
                    </span>
                    {targetBench ? (
                      <>
                        <span title={targetBench.name} className="text-slate-400">
                          {cardName(targetBench.name)} ({targetBench.ovr})
                        </span>
                        <ArrowRight className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                        <span title={candidate.name} className="font-extrabold text-sky-100">
                          {cardName(candidate.name)} ({candidate.ovr})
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
                      <span className="font-extrabold text-sky-100 break-keep">
                        벤치 #{activeBenchIndex + 1} 빈자리 → {candidate.name} (OVR{' '}
                        {candidate.ovr})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSlot({ area: 'bench', index: activeBenchIndex })
                    }
                    className="hit-40 inline-flex min-h-7 items-center gap-0.5 rounded px-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/[0.22] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    닫기
                    <X className="w-3 h-3 shrink-0" />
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



