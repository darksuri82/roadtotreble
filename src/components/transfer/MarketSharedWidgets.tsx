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
import { useEffect, useRef, useState } from 'react';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import type {
  MarketPreviewSlotRef,
  MarketSquadPreviewResult,
} from '../../engine/marketPreviewEngine';
import type { ManagerTraitId, WinterSellOffer } from '../../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../../types/league';
import { formatPlayerRecordName, type Player, type Position } from '../../types/player';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import {
  type BudgetPreviewState,
  getHeroOvrColor,
  MARKET_POS_CHIP_CLASS,
  type StarterComparison,
} from './marketUiUtils';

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
              className="flex-1 min-w-0 rounded-md border border-white/[0.09] bg-[#101723] px-2 py-1 text-[11px] font-semibold text-slate-200 focus:border-emerald-400/55 focus:outline-none"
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

    if (prefersReduced) {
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
  }, [player?.id, inquiryNonce, canSellOrRelease, offers.length]);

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
          좌측 스쿼드에서 선수의 <strong className="text-slate-200">[오퍼 타진]</strong>을 누르면 유럽 5대 리그 구단들에 공식 문의를 발송하고 현금 러브콜을 수신합니다.
        </p>
      </div>
    );
  }

  const scanLabel =
    progressPct < 52
      ? '유럽 5대 리그 구단들에 영입 문의 발송 중...'
      : '관심 구단 영입 위원회의 공식 현금 제안서 수신 중...';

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
            <span>{getPlayerAge(player)}세</span>
            <span>·</span>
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
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400/80 to-sky-400/85 transition-all duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <FastForward className="w-3 h-3" />
                  클릭 시 즉시 확인
                </span>
                <span className="text-emerald-300 font-bold">{progressPct}%</span>
              </div>
            </div>
          </button>
        ) : (
          <>
            {/* Arrived Love Calls Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>도착한 공식 러브콜 ({offers.length}건)</span>
              </div>
              <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                현재 예산 €{availableCashM}M
              </span>
            </div>

            {offers.length === 0 ? (
              <div className="empty-state py-6 text-xs">
                현재 조건으로 도착한 현금 오퍼가 없습니다. 자유계약(FA) 방출로 정리할 수 있습니다.
              </div>
            ) : (
              <div className="space-y-2.5">
                {offers.slice(0, revealedCount).map((offer) => {
                  const afterCashM = availableCashM + offer.offerCashM;
                  const isPremium = offer.deltaPct >= 0;

                  return (
                    <div
                      key={offer.id}
                      onMouseEnter={() =>
                        onPreviewBudget({
                          deltaM: offer.offerCashM,
                          label: `${player.name} 매각`,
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
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug break-keep">
                              &ldquo;{offer.pitch}&rdquo;
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-display text-lg font-black text-emerald-300 leading-none">
                            +€{offer.offerCashM}M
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

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                        <div className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                          예산 변화{' '}
                          <span className="text-slate-300">€{availableCashM}M</span>{' '}
                          <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                          <strong className="text-emerald-300">€{afterCashM}M</strong>
                        </div>
                        <button
                          type="button"
                          onFocus={() =>
                            onPreviewBudget({
                              deltaM: offer.offerCashM,
                              label: `${player.name} 매각`,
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
                          className="inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/[0.14] px-3 py-1 text-[11.5px] font-extrabold text-emerald-200 hover:border-emerald-300/75 hover:bg-emerald-500/[0.22] hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                        >
                          매각 수락 (+€{offer.offerCashM}M)
                        </button>
                      </div>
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
                    즉시 방출 시 자유계약(FA) 풀에 등록됩니다.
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
                    오퍼 거절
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
        className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
          mode === 'analysis'
            ? 'border-white/[0.12] bg-[#182334] text-white'
            : 'border-transparent text-slate-400 hover:text-slate-200'
        }`}
      >
        <BarChart3 className="w-3.5 h-3.5 text-sky-400/90 shrink-0" />
        <span>선수 분석 · 1:1 비교</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={mode === 'preview'}
        onClick={() => onChange('preview')}
        className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
          mode === 'preview'
            ? 'border-emerald-400/35 bg-[#152436] text-white'
            : 'border-transparent text-slate-400 hover:text-slate-200'
        }`}
      >
        <Users className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
        <span>내 스쿼드 · 케미 프리뷰</span>
        {chemDelta !== 0 && (
          <span
            className={`rounded px-1 py-px text-[9.5px] font-black leading-none ${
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
}: {
  preview: MarketSquadPreviewResult;
  managerTraitId: ManagerTraitId | null;
}) {
  const traitName = managerTraitId
    ? (MANAGER_TRAITS[managerTraitId]?.name ?? '감독 전술')
    : null;

  const ovrTone =
    preview.ovrDelta > 0
      ? 'border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200'
      : preview.ovrDelta < 0
        ? 'border-rose-400/30 bg-rose-500/[0.08] text-rose-200'
        : 'border-white/[0.08] bg-[#0a1019] text-slate-300';

  const chemTone =
    preview.chemDelta > 0
      ? 'border-emerald-400/35 bg-emerald-500/[0.10] text-emerald-200'
      : preview.chemDelta < 0
        ? 'border-rose-400/30 bg-rose-500/[0.08] text-rose-200'
        : 'border-white/[0.08] bg-[#0a1019] text-slate-300';

  const mgrTone = preview.candidateManagerMatch
    ? 'border-amber-400/35 bg-amber-500/[0.12] text-amber-200'
    : 'border-white/[0.08] bg-[#0a1019] text-slate-400';

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b border-white/[0.07] bg-[#0a1019] text-[10.5px] font-bold tabular-nums">
      <span
        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${ovrTone}`}
      >
        <span className="text-slate-400 font-semibold">선발 OVR</span>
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
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${chemTone}`}
      >
        <span className="text-slate-400 font-semibold">팀 케미</span>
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
      </span>

      <span
        title={traitName ? `우리 감독 특성: ${traitName}` : undefined}
        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 whitespace-nowrap ${mgrTone}`}
      >
        <span>
          {preview.candidateManagerMatch ? '★ 감독 궁합 일치' : '감독 궁합 불일치'}
        </span>
      </span>
    </div>
  );
}

const LINE_ROWS: readonly { pos: Position; label: string; tone: string }[] = [
  { pos: 'FW', label: 'FW', tone: 'text-rose-300' },
  { pos: 'MF', label: 'MF', tone: 'text-emerald-300' },
  { pos: 'DF', label: 'DF', tone: 'text-sky-300' },
  { pos: 'GK', label: 'GK', tone: 'text-amber-300' },
];

export function MarketSquadChemPreviewPanel({
  candidate,
  formation,
  preview,
  hasCustomSlot,
  onSelectSlot,
  onResetSlot,
  onPickReleasePlayerId,
  selectedReleasePlayerId,
}: {
  candidate: Player;
  formation: string;
  preview: MarketSquadPreviewResult;
  hasCustomSlot: boolean;
  onSelectSlot: (slot: MarketPreviewSlotRef) => void;
  onResetSlot: () => void;
  onPickReleasePlayerId?: (playerId: string) => void;
  selectedReleasePlayerId?: string | null;
}) {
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

  const formatDelta = (n: number) =>
    n > 0 ? `+${n}` : n < 0 ? `${n}` : '0';

  return (
    <div className="space-y-3">
      {/* Interactive Squad Lineup Board (FW / MF / DF / GK + Bench) */}
      <div className="rounded-lg border border-emerald-500/20 bg-[#081219] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-white">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>내 선발 11인 ({formation}) · 슬롯 클릭해 가상 투입</span>
          </div>
          {hasCustomSlot && (
            <button
              type="button"
              onClick={onResetSlot}
              className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-[#101926] px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:border-emerald-400/40 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              추천 슬롯
            </button>
          )}
        </div>

        {/* Pitch-inspired Lineup Rows */}
        <div className="space-y-1.5">
          {LINE_ROWS.map((line) => {
            const slotsInLine = preview.startersAfter.filter(
              (s) => s.position === line.pos,
            );
            if (slotsInLine.length === 0) return null;
            return (
              <div
                key={line.pos}
                className="flex items-stretch gap-1.5 rounded-md border border-white/[0.05] bg-[#0b1820]/80 p-1.5"
              >
                <span
                  className={`flex w-6 shrink-0 items-center justify-center text-[9.5px] font-black tracking-wider ${line.tone}`}
                >
                  {line.label}
                </span>
                <div className="grid flex-1 min-w-0 gap-1" style={{ gridTemplateColumns: `repeat(${slotsInLine.length}, minmax(0, 1fr))` }}>
                  {slotsInLine.map((slot) => {
                    const isTarget = slot.isCandidate;
                    const p = slot.player;
                    return (
                      <button
                        key={slot.slotIndex}
                        type="button"
                        onClick={() =>
                          onSelectSlot({ area: 'starter', index: slot.slotIndex })
                        }
                        title={
                          isTarget
                            ? `${slot.slotLabel} 슬롯에 ${candidate.name} 가상 투입 중`
                            : `클릭 시 ${slot.slotLabel} ${p?.name ?? '빈 슬롯'} 자리에 ${candidate.name} 가상 투입`
                        }
                        className={`relative min-w-0 rounded border px-1.5 py-1.5 text-left transition-colors cursor-pointer ${
                          isTarget
                            ? 'border-emerald-400/75 bg-emerald-500/[0.18] text-white'
                            : slot.isAdjacentToTarget
                              ? 'border-sky-400/30 bg-[#101c28] text-slate-200 hover:border-emerald-400/45'
                              : 'border-white/[0.07] bg-[#0e1622] text-slate-300 hover:border-white/[0.2] hover:bg-[#131e2e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[9px] tabular-nums">
                          <span
                            className={`font-black whitespace-nowrap ${
                              isTarget ? 'text-emerald-200' : 'text-slate-400'
                            }`}
                          >
                            {slot.slotLabel}
                          </span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            {isTarget ? (
                              <span className="rounded bg-emerald-400/25 px-1 text-[8.5px] font-black text-emerald-200">
                                투입
                              </span>
                            ) : slot.linkScoreDelta !== 0 ? (
                              <span
                                className={`font-black ${
                                  slot.linkScoreDelta > 0
                                    ? 'text-emerald-300'
                                    : 'text-rose-300'
                                }`}
                              >
                                {slot.linkScoreDelta > 0
                                  ? `+${slot.linkScoreDelta}선`
                                  : `${slot.linkScoreDelta}선`}
                              </span>
                            ) : null}
                            <strong
                              className={`font-display text-[11px] font-black ${
                                isTarget ? 'text-emerald-200' : 'text-white'
                              }`}
                            >
                              {p ? p.ovr : '—'}
                            </strong>
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[10px] font-bold leading-tight">
                          {p ? p.name : '빈 슬롯'}
                        </div>
                        {isTarget && slot.fitPenalty < 0 && (
                          <div className="mt-0.5 text-[8.5px] font-bold text-amber-300 whitespace-nowrap">
                            포지션 {slot.fitPenalty}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bench Strip (5 players) */}
        <div className="border-t border-white/[0.06] pt-2 space-y-1">
          <div className="text-[9.5px] font-bold text-slate-500">
            벤치 ({preview.benchAfter.filter((b) => b.player !== null).length}명)
          </div>
          <div className="flex flex-wrap gap-1">
            {preview.benchAfter.map((b) => {
              const p = b.player;
              const isTarget = b.isCandidate;
              return (
                <button
                  key={b.benchIndex}
                  type="button"
                  onClick={() =>
                    onSelectSlot({ area: 'bench', index: b.benchIndex })
                  }
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors cursor-pointer ${
                    isTarget
                      ? 'border-emerald-400/65 bg-emerald-500/[0.16] text-emerald-100'
                      : 'border-white/[0.07] bg-[#0c1420] text-slate-300 hover:border-white/[0.18]'
                  }`}
                >
                  <span className="text-[9px] font-black text-slate-500">
                    {p ? (p.mainPositions[0] ?? p.position) : '빈'}
                  </span>
                  <span className="max-w-[78px] truncate">
                    {p ? p.name : `벤치 #${b.benchIndex + 1}`}
                  </span>
                  {p && (
                    <strong className="font-bold text-slate-200">{p.ovr}</strong>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Replaced Slot & Position Fit / Line Ratings Breakdown */}
      <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-slate-500">
              가상 교체 슬롯
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-extrabold text-white">
              {preview.replacedPlayer ? (
                <>
                  <span className="text-slate-400 line-through">
                    {preview.replacedPlayer.name} ({preview.replacedPlayer.ovr})
                  </span>
                  <ArrowRight className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="text-emerald-200">
                    {candidate.name} ({candidate.ovr})
                  </span>
                </>
              ) : (
                <span className="text-emerald-200">
                  빈 슬롯 → {candidate.name} ({candidate.ovr})
                </span>
              )}
            </div>
          </div>

          {preview.candidateFit && (
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap tabular-nums ${fitTone}`}
            >
              {preview.candidateFit.slotLabel} · {preview.candidateFit.label}
              {preview.candidateFit.penalty < 0
                ? ` (${preview.candidateFit.penalty})`
                : ''}
            </span>
          )}
        </div>

        {/* Optional quick-select as FA swap release target */}
        {onPickReleasePlayerId &&
          preview.replacedPlayer &&
          !preview.replacedPlayer.isLoanedIn && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#101723] px-2.5 py-1.5 text-[10.5px]">
              <span className="text-slate-400 truncate">
                16명 교체 방출 대상으로 바로 지정
              </span>
              <button
                type="button"
                onClick={() =>
                  onPickReleasePlayerId(preview.replacedPlayer!.id)
                }
                className={`rounded border px-2 py-0.5 font-extrabold whitespace-nowrap cursor-pointer ${
                  selectedReleasePlayerId === preview.replacedPlayer.id
                    ? 'border-rose-400/55 bg-rose-500/20 text-rose-200'
                    : 'border-white/[0.12] bg-white/[0.04] text-slate-200 hover:border-rose-400/45 hover:text-rose-200'
                }`}
              >
                {selectedReleasePlayerId === preview.replacedPlayer.id
                  ? '방출 지정됨'
                  : `${preview.replacedPlayer.name} 방출 지정`}
              </button>
            </div>
          )}

        {/* Line Ratings & Manager Fit Delta Grid */}
        <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
          {[
            { label: 'ATT', after: preview.attAfter, delta: preview.attDelta },
            { label: 'MID', after: preview.midAfter, delta: preview.midDelta },
            { label: 'DEF', after: preview.defAfter, delta: preview.defDelta },
            {
              label: '감독궁합',
              after: preview.managerMatchedAfter,
              delta: preview.managerMatchedDelta,
              suffix: '명',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded border border-white/[0.06] bg-[#0e1522] px-1.5 py-1.5"
            >
              <div className="text-[9px] font-bold text-slate-500">
                {item.label}
              </div>
              <div className="mt-0.5 text-xs font-black text-white leading-none">
                {item.after}
                {item.suffix ?? ''}
              </div>
              <div
                className={`mt-1 text-[9.5px] font-extrabold leading-none ${
                  item.delta > 0
                    ? 'text-emerald-300'
                    : item.delta < 0
                      ? 'text-rose-300'
                      : 'text-slate-500'
                }`}
              >
                {item.delta === 0 ? '—' : formatDelta(item.delta)}
              </div>
            </div>
          ))}
        </div>

        {/* 4-Pillar Chemistry Breakdown Delta */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-bold tabular-nums">
          {[
            { label: '구단', val: preview.breakdownDelta.club },
            { label: '국적', val: preview.breakdownDelta.nation },
            { label: '스타일', val: preview.breakdownDelta.style },
            { label: '엘리트', val: preview.breakdownDelta.elite },
          ].map((b) => (
            <span
              key={b.label}
              className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                b.val > 0
                  ? 'border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200'
                  : b.val < 0
                    ? 'border-rose-400/30 bg-rose-500/[0.10] text-rose-200'
                    : 'border-white/[0.06] bg-white/[0.02] text-slate-500'
              }`}
            >
              {b.label} {b.val === 0 ? '0' : formatDelta(b.val)}선
            </span>
          ))}
          {preview.sameLeagueNeighborCount > 0 && (
            <span className="rounded border border-sky-400/25 bg-sky-500/[0.08] px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
              동일 리그 인접 {preview.sameLeagueNeighborCount}명
            </span>
          )}
        </div>
      </div>

      {/* Activated vs Broken Synergy Links Detail */}
      <div className="rounded-lg border border-white/[0.08] bg-[#0a1019] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-400">
          <span>실시간 시너지 변화 상세</span>
          <span className="tabular-nums text-slate-300">
            투입 시 개인 시너지{' '}
            <strong className="text-emerald-300">
              +{preview.candidateSlotBonus}
            </strong>{' '}
            ({preview.candidateLineCount}선)
          </span>
        </div>

        {preview.gainedLinks.length === 0 && preview.lostLinks.length === 0 ? (
          <div className="text-[11px] text-slate-500 break-keep">
            {preview.targetSlot.area === 'bench'
              ? '벤치 슬롯 배치 시 선발 케미스트리 변동이 없습니다. 상단 선발 슬롯을 클릭해 시너지를 확인하세요.'
              : '선택한 슬롯에서 새로 생기거나 끊어지는 연결 시너지 변동이 없습니다.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {preview.gainedLinks.length > 0 && (
              <div className="space-y-1">
                <div className="text-[9.5px] font-extrabold text-emerald-300">
                  + 새로 활성화되는 시너지 ({preview.gainedLinks.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {preview.gainedLinks.map((lnk, idx) => (
                    <span
                      key={`g-${lnk.partnerSlotIndex}-${lnk.lineType}-${idx}`}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/30 bg-emerald-500/[0.10] px-1.5 py-0.5 text-[10px] font-bold text-emerald-100 whitespace-nowrap"
                    >
                      <span>{lnk.label}</span>
                      <span className="text-emerald-300/80">· {lnk.partnerName}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {preview.lostLinks.length > 0 && (
              <div className="space-y-1">
                <div className="text-[9.5px] font-extrabold text-rose-300/90">
                  - 끊어지는 기존 시너지 ({preview.lostLinks.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {preview.lostLinks.map((lnk, idx) => (
                    <span
                      key={`l-${lnk.partnerSlotIndex}-${lnk.lineType}-${idx}`}
                      className="inline-flex items-center gap-1 rounded border border-rose-400/25 bg-rose-500/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-rose-200/90 whitespace-nowrap"
                    >
                      <span>{lnk.label}</span>
                      <span className="text-rose-300/75">· {lnk.partnerName}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

