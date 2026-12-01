import {
  ArrowLeft,
  Check,
  Coins,
  Inbox,
  Radio,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  countSquadGoalkeepers,
  estimateOffseasonListingValuation,
  generateOffseasonListingCashOffers,
} from '../../engine/offseasonEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { OffseasonListingOffer } from '../../types/dynasty';
import type { OtherLeagueSeasonState, UserClubProfile } from '../../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../../types/league';
import type { Player } from '../../types/player';
import { JerseySvg } from '../common/JerseySvg';

const LISTING_WAIT_MS = 3000;

interface OffseasonPlayerSaleModalProps {
  open: boolean;
  onClose: () => void;
  userClub: UserClubProfile;
  starters: (Player | null)[];
  bench: (Player | null)[];
  cashM: number;
  combinedStats: Record<string, PlayerSeasonStats>;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  listedAttemptedPlayerIds: string[];
  listedSoldPlayerIds: string[];
  onMarkListed: (playerId: string) => void;
  onConfirmSale: (payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    offerCashM: number;
  }) => void;
}

type ModalPhase = 'table' | 'waiting' | 'offers';

/** Clean, crisp 1px pixel art Transfer Desk banner matching SeasonBridgeStoryModal quality */
function PixelTransferDeskHeaderSvg({
  primary,
  secondary,
}: {
  primary: string;
  secondary: string;
}) {
  return (
    <svg
      viewBox="0 0 360 72"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp h-full w-full"
      aria-hidden="true"
    >
      {/* Layered architectural dark slate office backdrop */}
      <rect x={0} y={0} width={360} height={24} fill="#080e1a" />
      <rect x={0} y={24} width={360} height={26} fill="#0d1729" />
      <rect x={0} y={50} width={360} height={22} fill="#09101c" />
      {/* Subtle 1px ordered dither transition */}
      {Array.from({ length: 90 }, (_, i) => (
        <g key={`dt-${i}`}>
          <rect x={i * 4} y={23} width={2} height={1} fill="#0d1729" />
          <rect x={i * 4 + 2} y={24} width={2} height={1} fill="#080e1a" />
        </g>
      ))}
      {/* Panoramic evening glass windows showing distant stadium lights */}
      {[18, 92, 166, 240, 314].map((wx, idx) => (
        <g key={`win-${wx}`}>
          <rect x={wx} y={10} width={54} height={34} fill="#0b1526" />
          <rect x={wx} y={10} width={54} height={1} fill="#1e293b" />
          <rect x={wx} y={43} width={54} height={1} fill="#1e293b" />
          <rect x={wx} y={10} width={1} height={34} fill="#1e293b" />
          <rect x={wx + 53} y={10} width={1} height={34} fill="#1e293b" />
          {/* Distant skyline silhouette */}
          <rect x={wx + 4} y={28 + (idx % 2) * 3} width={12} height={15 - (idx % 2) * 3} fill="#111f36" />
          <rect x={wx + 20} y={24 + ((idx + 1) % 2) * 4} width={16} height={19 - ((idx + 1) % 2) * 4} fill="#14243e" />
          <rect x={wx + 40} y={30} width={10} height={13} fill="#0f1c30" />
          {/* Warm window glow dots */}
          <rect x={wx + 8} y={33} width={2} height={2} fill="#fde047" opacity={0.45} />
          <rect x={wx + 25} y={30} width={2} height={2} fill="#38bdf8" opacity={0.45} />
          <rect x={wx + 31} y={34} width={2} height={2} fill="#fef08a" opacity={0.35} />
        </g>
      ))}
      {/* Club accent fascia trim */}
      <rect x={0} y={48} width={360} height={2} fill={primary} opacity={0.75} />
      <rect x={0} y={50} width={360} height={1} fill={secondary} opacity={0.45} />
      {/* Transfer Ticker Board (right side) */}
      <rect x={246} y={14} width={96} height={26} fill="#070d17" />
      <rect x={246} y={14} width={96} height={1} fill="#10b981" opacity={0.8} />
      <rect x={246} y={39} width={96} height={1} fill="#1e293b" />
      <rect x={252} y={20} width={26} height={2} fill="#34d399" opacity={0.85} />
      <rect x={284} y={20} width={18} height={2} fill="#fbbf24" opacity={0.8} />
      <rect x={252} y={26} width={38} height={2} fill="#38bdf8" opacity={0.65} />
      <rect x={296} y={26} width={22} height={2} fill="#94a3b8" opacity={0.5} />
      <rect x={252} y={32} width={20} height={2} fill="#34d399" opacity={0.65} />
      <rect x={278} y={32} width={32} height={2} fill="#e2e8f0" opacity={0.45} />
      {/* Subtle overhead ambient beam */}
      <g shapeRendering="auto">
        <polygon points="110,0 250,0 296,72 64,72" fill="#10b981" opacity={0.045} />
      </g>
    </svg>
  );
}

export function OffseasonPlayerSaleModal({
  open,
  onClose,
  userClub,
  starters,
  bench,
  cashM,
  combinedStats,
  userLeagueId,
  userLeagueClubs,
  otherLeagues,
  listedAttemptedPlayerIds,
  listedSoldPlayerIds,
  onMarkListed,
  onConfirmSale,
}: OffseasonPlayerSaleModalProps) {
  useBodyScrollLock(open);

  const [phase, setPhase] = useState<ModalPhase>('table');
  const [activePlayer, setActivePlayer] = useState<Player | null>(null);
  const [waitProgressPct, setWaitProgressPct] = useState(0);
  const [offers, setOffers] = useState<OffseasonListingOffer[]>([]);
  const [saleBanner, setSaleBanner] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  // Clean up any running timer on unmount or close
  useEffect(() => {
    if (!open) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setPhase('table');
      setActivePlayer(null);
      setOffers([]);
      setWaitProgressPct(0);
      setSaleBanner(null);
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open]);

  const gkCount = useMemo(
    () => countSquadGoalkeepers(starters, bench),
    [starters, bench],
  );

  const attemptedSet = useMemo(
    () => new Set(listedAttemptedPlayerIds),
    [listedAttemptedPlayerIds],
  );
  const soldSet = useMemo(() => new Set(listedSoldPlayerIds), [listedSoldPlayerIds]);

  const squadRows = useMemo(() => {
    const entries: Array<{
      player: Player;
      area: 'starter' | 'bench';
      age: number;
      valuation: ReturnType<typeof estimateOffseasonListingValuation>;
      disabledReason: string | null;
    }> = [];

    const pushPlayer = (player: Player | null, area: 'starter' | 'bench') => {
      if (!player) return;
      const age = getPlayerAge(player);
      const valuation = estimateOffseasonListingValuation(
        player,
        combinedStats[player.id],
      );
      let disabledReason: string | null = null;
      if (soldSet.has(player.id)) {
        disabledReason = '매각 완료';
      } else if (attemptedSet.has(player.id)) {
        disabledReason = '등록 완료';
      } else if (player.isRetiringThisSeason) {
        disabledReason = '은퇴 예정';
      } else if (player.position === 'GK' && gkCount <= 1) {
        disabledReason = '유일 GK 보호';
      }
      entries.push({ player, area, age, valuation, disabledReason });
    };

    starters.forEach((p) => pushPlayer(p, 'starter'));
    bench.forEach((p) => pushPlayer(p, 'bench'));

    return entries.sort(
      (a, b) =>
        (a.disabledReason ? 1 : 0) - (b.disabledReason ? 1 : 0) ||
        b.valuation.marketValueM - a.valuation.marketValueM ||
        b.player.ovr - a.player.ovr,
    );
  }, [starters, bench, combinedStats, attemptedSet, soldSet, gkCount]);

  if (!open) return null;

  const startListingPlayer = (player: Player) => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setSaleBanner(null);
    setActivePlayer(player);
    setOffers([]);
    setWaitProgressPct(0);
    setPhase('waiting');

    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / LISTING_WAIT_MS) * 100));
      setWaitProgressPct(pct);
      if (elapsed >= LISTING_WAIT_MS) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const generated = generateOffseasonListingCashOffers({
          player,
          combinedStats,
          userLeagueId,
          userLeagueClubs,
          otherLeagues,
        });
        onMarkListed(player.id);
        setOffers(generated);
        setPhase('offers');
      }
    }, 50);
  };

  const handleAcceptOffer = (offer: OffseasonListingOffer) => {
    onConfirmSale({
      playerId: offer.player.id,
      buyingClub: offer.buyingClub,
      buyingLeagueId: offer.buyingLeagueId,
      offerCashM: offer.offerCashM,
    });
    setSaleBanner(
      `${offer.player.name} → ${offer.buyingClub.name} (+€${offer.offerCashM}M) 매각 확정`,
    );
    setActivePlayer(null);
    setOffers([]);
    setPhase('table');
  };

  const handleBackToTable = () => {
    if (phase === 'waiting') return;
    setActivePlayer(null);
    setOffers([]);
    setPhase('table');
  };

  const waitStageLabel =
    waitProgressPct < 36
      ? '유럽 5대 리그 구단에 매물 정보를 공유하고 있습니다...'
      : waitProgressPct < 74
        ? '관심 구단 영입 위원회가 이적료를 검토 중입니다...'
        : '도착한 공식 현금 러브콜을 취합하고 있습니다...';

  const activeValuation = activePlayer
    ? estimateOffseasonListingValuation(activePlayer, combinedStats[activePlayer.id])
    : null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center bg-slate-950/88 p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="오프시즌 선수 매물 등록 및 현금 매각"
    >
      <div className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1018] shadow-2xl">
        {/* Clean Pixel Transfer Desk Header Banner */}
        <div className="relative h-[86px] sm:h-[96px] shrink-0 overflow-hidden border-b border-slate-800 bg-[#080d16]">
          <PixelTransferDeskHeaderSvg
            primary={userClub.primaryColor || '#10b981'}
            secondary={userClub.secondaryColor || '#f8fafc'}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1018] via-[#0b1018]/40 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-4 sm:px-5 pb-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide text-emerald-300">
                <Tag className="w-3 h-3" />
                SUMMER TRANSFER LISTING · 현금 매각
              </div>
              <h2 className="text-base sm:text-lg font-black text-white truncate">
                {phase === 'table'
                  ? '우리 팀 선수 매물 등록'
                  : phase === 'waiting'
                    ? `${activePlayer?.name ?? ''} 매물 시장 반응 확인 중`
                    : `${activePlayer?.name ?? ''} 도착한 현금 러브콜`}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-lg border border-emerald-500/35 bg-slate-950/85 px-2.5 py-1 text-xs font-black text-emerald-300 tabular-nums whitespace-nowrap">
                <Coins className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
                €{cashM}M
              </span>
              <button
                type="button"
                disabled={phase === 'waiting'}
                onClick={onClose}
                aria-label="닫기"
                className="rounded-lg border border-slate-700/80 bg-slate-950/80 p-1.5 text-slate-400 hover:text-white disabled:opacity-40 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3.5">
          {saleBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2.5 text-xs font-extrabold text-emerald-200">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saleBanner}</span>
            </div>
          )}

          {/* PHASE 1: Clean Valuation Table */}
          {phase === 'table' && (
            <>
              <p className="text-xs text-slate-400 leading-relaxed break-keep">
                매물로 등록한 선수는 약 <strong className="text-slate-200">3초</strong>간 유럽 5대 리그 구단들의 검토를 거쳐{' '}
                <strong className="text-emerald-300">현금 오퍼</strong>가 도착합니다. 시장 수요에 따라 관심 구단이 없을 수도 있으며, 선수당 오프시즌 1회 등록할 수 있습니다.
              </p>

              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0e1521]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0a1019] text-[10.5px] font-extrabold text-slate-400">
                      <th className="py-2.5 px-3">선수</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">몸값(시장가)</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">예상 판매가</th>
                      <th className="py-2.5 px-2 text-center whitespace-nowrap">수요</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">매물 등록</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/75 tabular-nums">
                    {squadRows.map(({ player, area, age, valuation, disabledReason }) => {
                      const demandCls =
                        valuation.demandTier === 'high'
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                          : valuation.demandTier === 'medium'
                            ? 'border-sky-500/35 bg-sky-500/12 text-sky-300'
                            : 'border-slate-700 bg-slate-800/80 text-slate-400';

                      return (
                        <tr
                          key={player.id}
                          className={`transition-colors ${
                            disabledReason
                              ? 'opacity-55 bg-[#0b1018]/60'
                              : 'hover:bg-slate-800/35'
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="rounded bg-slate-800 px-1.5 py-px font-mono text-[10px] font-bold text-slate-200 shrink-0">
                                {player.mainPositions[0] ?? player.position}
                              </span>
                              <span className="font-bold text-white truncate max-w-[130px] sm:max-w-[170px]">
                                {player.name}
                              </span>
                              {area === 'bench' && (
                                <span className="hidden sm:inline rounded bg-slate-800/80 px-1 py-px text-[9.5px] font-semibold text-slate-400 shrink-0">
                                  벤치
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              OVR <strong className="text-slate-200">{player.ovr}</strong> · {age}세
                              {player.awakening ? ' · 🔥각성' : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-bold text-slate-300 whitespace-nowrap">
                            €{valuation.marketValueM}M
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-extrabold text-amber-300 whitespace-nowrap">
                            €{valuation.expectedMinM}~{valuation.expectedMaxM}M
                          </td>
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${demandCls}`}
                            >
                              {valuation.demandLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {disabledReason ? (
                              <span className="text-[10.5px] font-bold text-slate-500">
                                {disabledReason}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startListingPlayer(player)}
                                className="rounded-lg border border-amber-400/45 bg-amber-500/14 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition cursor-pointer whitespace-nowrap"
                              >
                                매물 올리기
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* PHASE 2: 3-Second Market Inquiry Wait */}
          {phase === 'waiting' && activePlayer && activeValuation && (
            <div className="py-6 sm:py-8 px-2 flex flex-col items-center text-center space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/12 text-emerald-300">
                <Radio className="w-6 h-6 animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="text-sm sm:text-base font-black text-white">
                  {activePlayer.name}{' '}
                  <span className="text-xs font-bold text-slate-400">
                    ({activePlayer.mainPositions[0] ?? activePlayer.position} · OVR {activePlayer.ovr})
                  </span>
                </div>
                <p className="text-xs text-slate-300">{waitStageLabel}</p>
              </div>

              <div className="w-full max-w-sm space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-75"
                    style={{ width: `${waitProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-400 tabular-nums">
                  <span>
                    몸값 €{activeValuation.marketValueM}M · 예상 €{activeValuation.expectedMinM}~
                    {activeValuation.expectedMaxM}M
                  </span>
                  <span className="text-emerald-300 font-bold">{waitProgressPct}%</span>
                </div>
              </div>
            </div>
          )}

          {/* PHASE 3: Incoming Cash Offers (or 0 Offers) */}
          {phase === 'offers' && activePlayer && activeValuation && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0e1521] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                    {activePlayer.mainPositions[0] ?? activePlayer.position}
                  </span>
                  <span className="font-black text-white truncate">
                    {activePlayer.name}
                  </span>
                  <span className="text-slate-400">
                    OVR {activePlayer.ovr} · {getPlayerAge(activePlayer)}세
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  시장가 <strong className="text-slate-200">€{activeValuation.marketValueM}M</strong> ·
                  수신 오퍼 <strong className="text-emerald-300">{offers.length}건</strong>
                </div>
              </div>

              {offers.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0e1521] px-4 py-8 text-center space-y-2.5">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-400">
                    <Inbox className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-black text-slate-200">
                    도착한 현금 러브콜이 없습니다
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed break-keep">
                    유럽 5대 리그 구단들이 스쿼드 사정과 연봉 부담을 이유로 이번 이적시장에서{' '}
                    {activePlayer.name}에 대한 공식 현금 제안을 보내지 않았습니다.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    공식 현금 오퍼 {offers.length}건 도착 (1곳 선택 시 즉시 매각)
                  </div>
                  {offers.map((offer) => {
                    const diffPct = Math.round(
                      ((offer.offerCashM - offer.marketValueM) /
                        Math.max(1, offer.marketValueM)) *
                        100,
                    );
                    return (
                      <div
                        key={offer.id}
                        className="rounded-xl border border-slate-700/80 bg-[#0e1521] p-3.5 space-y-2.5 transition hover:border-emerald-500/45"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <JerseySvg
                              primaryColor={offer.buyingClub.primaryColor}
                              secondaryColor={offer.buyingClub.secondaryColor}
                              pattern="solid"
                              label={offer.buyingClub.shortName}
                              size={32}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-black text-white truncate">
                                  {offer.buyingClub.name}
                                </span>
                                <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-px text-[10px] font-bold text-slate-300 shrink-0">
                                  {offer.leagueLabel}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5 break-keep">
                                {offer.pitch}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right tabular-nums">
                              <div className="text-base font-black text-emerald-300">
                                +€{offer.offerCashM}M
                              </div>
                              <div
                                className={`text-[10px] font-bold ${
                                  diffPct >= 0 ? 'text-emerald-400' : 'text-amber-300'
                                }`}
                              >
                                시장가 대비 {diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAcceptOffer(offer)}
                              className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition cursor-pointer whitespace-nowrap"
                            >
                              매각 수락
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#0e1521] px-4 sm:px-5 py-3">
          {phase === 'offers' ? (
            <>
              <button
                type="button"
                onClick={handleBackToTable}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-200 hover:text-white transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {offers.length > 0 ? '모두 거절 · 목록으로' : '목록으로 돌아가기'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700/80 bg-[#0b1018] px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white transition cursor-pointer whitespace-nowrap"
              >
                창 닫기
              </button>
            </>
          ) : phase === 'waiting' ? (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Search className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
              <span>유럽 이적시장 회신 대기 중...</span>
            </div>
          ) : (
            <>
              <span className="text-[11px] text-slate-400">
                매각으로 생긴 빈자리는 Step 3 유스 · Step 4 여름 이적에서 충원할 수 있습니다.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-extrabold text-slate-100 hover:bg-slate-700 transition cursor-pointer whitespace-nowrap"
              >
                닫기
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
