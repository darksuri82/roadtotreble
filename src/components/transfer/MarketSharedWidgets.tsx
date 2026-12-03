import {
  ArrowRight,
  CheckCircle2,
  FastForward,
  Lock,
  Radio,
  UserMinus,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import type { WinterSellOffer } from '../../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../../types/league';
import { formatPlayerRecordName, type Player } from '../../types/player';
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

export function StarterHeadToHeadCard({
  target,
  comparison,
}: {
  target: Player;
  comparison: StarterComparison;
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

  return (
    <div className="rounded-lg border border-white/[0.07] bg-[#0a1019] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold tracking-wide text-slate-400 whitespace-nowrap">
          우리 팀 동포지션 주전 1:1 비교
        </span>
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums whitespace-nowrap ${verdictPill}`}
        >
          {comparison.verdict === 'upgrade'
            ? `주전 ▲+${comparison.delta} 업그레이드`
            : comparison.verdict === 'even'
              ? '주전 동급 · 로테이션'
              : comparison.verdict === 'fill'
                ? '포지션 신규 보강'
                : `주전 대비 ${comparison.delta}`}
        </span>
      </div>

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
