import {
  ArrowLeft,
  Check,
  Coins,
  Inbox,
  Radio,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyTalkToOffer, getSaleTalkId } from '../../engine/clubBusinessEngine';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  countSquadGoalkeepers,
  estimateOffseasonListingValuation,
  generateOffseasonListingCashOffers,
} from '../../engine/offseasonEngine';
import { computeSaleNetProceeds } from '../../engine/transferEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { OffseasonListingOffer } from '../../types/dynasty';
import type { OtherLeagueSeasonState, UserClubProfile } from '../../types/game';
import type { Club, LeagueId, PlayerSeasonStats } from '../../types/league';
import type { Player } from '../../types/player';
import { PriceTalkPanel } from '../club/PriceTalkPanel';
import { JerseySvg } from '../common/JerseySvg';

// v12.68.0: market check is shown briefly; the offers do not depend on the wait.
const LISTING_WAIT_MS = 450;

interface OffseasonPlayerSaleModalProps {
  open: boolean;
  onClose: () => void;
  userClub: UserClubProfile;
  starters: (Player | null)[];
  bench: (Player | null)[];
  cashM: number;
  currentSeasonNumber?: number;
  combinedStats: Record<string, PlayerSeasonStats>;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  listedAttemptedPlayerIds: string[];
  listedSoldPlayerIds: string[];
  /** v12.80.0: players whose contract decision is still pending (buyers pay less for them) */
  expiringPlayerIds?: string[];
  onMarkListed: (playerId: string) => void;
  onConfirmSale: (payload: {
    playerId: string;
    buyingClub: Club;
    buyingLeagueId: LeagueId;
    offerCashM: number;
  }) => void;
}

type ModalPhase = 'table' | 'waiting' | 'offers';

export function OffseasonPlayerSaleModal({
  open,
  onClose,
  userClub,
  starters,
  bench,
  cashM,
  currentSeasonNumber = 2,
  combinedStats,
  userLeagueId,
  userLeagueClubs,
  otherLeagues,
  listedAttemptedPlayerIds,
  listedSoldPlayerIds,
  expiringPlayerIds,
  onMarkListed,
  onConfirmSale,
}: OffseasonPlayerSaleModalProps) {
  const { state } = useGame();
  useBodyScrollLock(open);

  const [phase, setPhase] = useState<ModalPhase>('table');
  useModalEscape(onClose, open && phase !== 'waiting');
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
  const expiringSet = useMemo(() => new Set(expiringPlayerIds ?? []), [expiringPlayerIds]);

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
        currentSeasonNumber,
        expiringSet.has(player.id),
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
  }, [starters, bench, combinedStats, currentSeasonNumber, attemptedSet, soldSet, expiringSet, gkCount]);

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
          currentSeasonNumber,
          contractExpiring: expiringSet.has(player.id),
        });
        onMarkListed(player.id);
        setOffers(generated);
        setPhase('offers');
      }
    }, 50);
  };

  const handleAcceptOffer = (offer: OffseasonListingOffer) => {
    const proceeds = computeSaleNetProceeds(offer.offerCashM);
    onConfirmSale({
      playerId: offer.player.id,
      buyingClub: offer.buyingClub,
      buyingLeagueId: offer.buyingLeagueId,
      offerCashM: offer.offerCashM,
    });
    setSaleBanner(
      `${offer.player.name} → ${offer.buyingClub.name} (합의 €${proceeds.grossFeeM}M · 수수료(-15%) -€${proceeds.commissionFeeM}M → 실수령 +€${proceeds.netProceedsM}M) 매각 확정`,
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
    ? estimateOffseasonListingValuation(
        activePlayer,
        combinedStats[activePlayer.id],
        currentSeasonNumber,
        expiringSet.has(activePlayer.id),
      )
    : null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="오프시즌 선수 매물 등록 및 현금 매각"
    >
      <div className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden">
        {/* Clean Dark Navy Broadcast Header */}
        <div className="modal-header shrink-0 bg-panel sm:px-5">
          <div className="min-w-0">
            <div className="hud-eyebrow mb-0.5 pl-2.5 text-slate-400 truncate">
              {userClub.name} · 현금 매각
            </div>
            <h2 className="modal-title truncate">
              {phase === 'table'
                ? '우리 팀 선수 매물 등록'
                : phase === 'waiting'
                  ? `${activePlayer?.name ?? ''} 매물 시장 반응 확인 중`
                  : `${activePlayer?.name ?? ''}에게 도착한 현금 러브콜`}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-black text-emerald-300 tabular-nums whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              €{cashM}M
            </span>
            <button
              type="button"
              disabled={phase === 'waiting'}
              onClick={onClose}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3.5">
          {saleBanner && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2 text-xs font-extrabold text-emerald-200 tabular-nums">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="min-w-0 break-keep">{saleBanner}</span>
            </div>
          )}

          {/* PHASE 1: Clean Valuation Table */}
          {phase === 'table' && (
            <>
              <p className="text-xs text-slate-400 leading-relaxed break-keep">
                선수당 오프시즌 1회 등록 · 수요가 낮으면 <strong className="text-emerald-300">현금 오퍼</strong>가 오지 않을 수 있습니다.
              </p>

              <div className="overflow-x-auto rounded-lg border border-line bg-canvas">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line-strong text-[10.5px] font-bold text-slate-500">
                      <th className="py-2.5 px-3">선수</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap max-sm:hidden">몸값(시장가)</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">예상 판매가</th>
                      <th className="py-2.5 px-2 text-center whitespace-nowrap max-sm:hidden">수요</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">매물 등록</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {squadRows.map(({ player, area, age, valuation, disabledReason }) => {
                      const demandCls =
                        valuation.demandTier === 'high'
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                          : valuation.demandTier === 'medium'
                            ? 'border-sky-500/35 bg-sky-500/12 text-sky-300'
                            : 'border-line text-slate-500';

                      return (
                        <tr
                          key={player.id}
                          className={`transition-colors duration-150 ${
                            disabledReason
                              ? 'opacity-50'
                              : 'hover:bg-hover/40'
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="hud-chip font-mono shrink-0">
                                {player.mainPositions[0] ?? player.position}
                              </span>
                              <span className="font-bold text-white truncate max-w-[130px] sm:max-w-[170px]">
                                {player.name}
                              </span>
                              {area === 'bench' && (
                                <span className="hidden sm:inline text-[9.5px] font-semibold text-slate-500 shrink-0 whitespace-nowrap">
                                  벤치
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-500 whitespace-nowrap">
                              OVR <strong className="text-slate-200">{player.ovr}</strong> · {age}세
                              {player.awakening ? ' · 🔥각성' : ''}
                              {valuation.contractExpiringDiscountPct ? (
                                <span className="text-amber-300/90"> · 계약 만료 할인</span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-bold text-slate-300 whitespace-nowrap max-sm:hidden">
                            €{valuation.marketValueM}M
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-extrabold text-amber-300 whitespace-nowrap">
                            €{valuation.expectedMinM}~{valuation.expectedMaxM}M
                            <div className="sm:hidden mt-0.5 text-[10px] font-semibold text-slate-500">
                              시장가 €{valuation.marketValueM}M · {valuation.demandLabel}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center whitespace-nowrap max-sm:hidden">
                            <span
                              className={`inline-flex rounded border px-1.5 py-px text-[10px] font-bold ${demandCls}`}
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
                                className="btn-ghost min-h-8 border-amber-400/45 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/10 hover:text-amber-100"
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
              <Radio className="w-6 h-6 text-emerald-400 animate-pulse" />
              <div className="space-y-1">
                <div className="text-sm sm:text-base font-black text-white break-keep">
                  {activePlayer.name}{' '}
                  <span className="text-xs font-bold text-slate-400">
                    ({activePlayer.mainPositions[0] ?? activePlayer.position} · OVR {activePlayer.ovr})
                  </span>
                </div>
                <p className="text-xs text-slate-400 break-keep">{waitStageLabel}</p>
              </div>

              <div className="w-full max-w-sm space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-hover">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${waitProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-400 tabular-nums">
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="hud-chip font-mono shrink-0">
                    {activePlayer.mainPositions[0] ?? activePlayer.position}
                  </span>
                  <span className="font-black text-white truncate">
                    {activePlayer.name}
                  </span>
                  <span className="text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    OVR {activePlayer.ovr} · {getPlayerAge(activePlayer)}세
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  시장가 <strong className="text-slate-200">€{activeValuation.marketValueM}M</strong> ·
                  수신 오퍼 <strong className="text-emerald-300">{offers.length}건</strong>
                </div>
              </div>

              {offers.length === 0 ? (
                <div className="empty-state py-8">
                  <Inbox className="w-5 h-5 text-slate-500" />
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
                  <div className="hud-title text-xs tabular-nums">
                    공식 현금 오퍼 {offers.length}건 도착 (1곳 선택 시 즉시 매각)
                  </div>
                  {offers.map((listed) => {
                    const talkId = getSaleTalkId(listed.player.id, listed.buyingClub.id, 'summer');
                    const talked = applyTalkToOffer(state.season?.clubBusiness, talkId, listed.offerCashM);
                    const offer = { ...listed, offerCashM: talked.priceM };
                    const proceeds = computeSaleNetProceeds(offer.offerCashM);
                    const diffPct = Math.round(
                      ((offer.offerCashM - offer.marketValueM) /
                        Math.max(1, offer.marketValueM)) *
                        100,
                    );
                    return (
                      <div
                        key={offer.id}
                        className="border-b border-line py-3 last:border-b-0 last:pb-0 space-y-2"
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
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="text-sm font-black text-white truncate">
                                  {offer.buyingClub.name}
                                </span>
                                <span className="hud-chip shrink-0">
                                  {offer.leagueLabel}
                                </span>
                                {offer.depreciationReason && (
                                  <span className="rounded border border-rose-400/35 bg-rose-500/12 px-1.5 py-px text-[9.5px] font-bold text-rose-200 whitespace-nowrap">
                                    {offer.depreciationReason}
                                  </span>
                                )}
                                {offer.contractExpiringDiscountPct ? (
                                  <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-px text-[9.5px] font-bold text-amber-200 whitespace-nowrap">
                                    계약 만료 -{offer.contractExpiringDiscountPct}%
                                  </span>
                                ) : offer.contractExpiryIgnored ? (
                                  <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-px text-[9.5px] font-bold text-emerald-200 whitespace-nowrap">
                                    만료 무시
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5 break-keep">
                                {offer.pitch}
                              </p>
                            </div>
                          </div>

                          <div className="ml-auto flex items-center gap-2.5 shrink-0">
                            <div className="text-right tabular-nums whitespace-nowrap">
                              <div className="text-base font-black text-emerald-300">
                                +€{proceeds.netProceedsM}M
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
                              disabled={talked.walked}
                              onClick={() => handleAcceptOffer(offer)}
                              className="btn-ghost border-emerald-500/50 px-3.5 py-2 text-xs text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200"
                            >
                              {talked.walked ? '협상 결렬' : '매각 수락'}
                            </button>
                          </div>
                        </div>
                        <div className="rounded border border-line bg-canvas px-2.5 py-1 text-[10.5px] text-slate-300 tabular-nums break-keep">
                          합의 이적료 <strong className="text-white">€{proceeds.grossFeeM}M</strong> · 수수료(-15%){' '}
                          <strong className="text-rose-300">-€{proceeds.commissionFeeM}M</strong> → 실수령{' '}
                          <strong className="text-emerald-300">€{proceeds.netProceedsM}M</strong>
                        </div>
                        <PriceTalkPanel
                          talkId={talkId}
                          kind="sale"
                          playerId={listed.player.id}
                          basePriceM={listed.offerCashM}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="modal-footer shrink-0 justify-between sm:px-5">
          {phase === 'offers' ? (
            <>
              <button
                type="button"
                onClick={handleBackToTable}
                className="btn-ghost px-3.5 py-2 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {offers.length > 0 ? '모두 거절 · 목록으로' : '목록으로 돌아가기'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost px-3.5 py-2 text-xs"
              >
                창 닫기
              </button>
            </>
          ) : phase === 'waiting' ? (
            <div className="flex min-h-8 items-center gap-1.5 text-[11px] text-slate-400">
              <Search className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              <span>유럽 이적시장 회신 대기 중...</span>
            </div>
          ) : (
            <>
              <span className="min-w-0 text-[11px] text-slate-400 break-keep">
                매각으로 생긴 빈자리는 3단계 유스 · 4단계 여름 이적에서 채울 수 있습니다.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost shrink-0 px-4 py-2 text-xs"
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
