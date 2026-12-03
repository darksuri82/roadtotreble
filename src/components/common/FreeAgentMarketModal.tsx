import {
  ArrowLeft,
  Coins,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  getAlwaysFaMarketListings,
  MAX_ALWAYS_FA_SIGNINGS_PER_SEASON,
  type AlwaysFaListing,
} from '../../engine/alwaysFaMarketEngine';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from '../../engine/offseasonEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { Player, Position } from '../../types/player';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PlayerDetailModal } from './PlayerDetailModal';

interface FreeAgentMarketModalProps {
  onClose: () => void;
  editLocked?: boolean;
}

type PosFilter = 'ALL' | Position;

const POS_FILTERS: readonly { id: PosFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'GK', label: 'GK' },
  { id: 'DF', label: 'DF' },
  { id: 'MF', label: 'MF' },
  { id: 'FW', label: 'FW' },
];

const POS_BADGE_CLASS: Record<Position, string> = {
  FW: 'border-rose-400/40 bg-rose-500/12 text-rose-200',
  MF: 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200',
  DF: 'border-sky-400/40 bg-sky-500/12 text-sky-200',
  GK: 'border-amber-400/40 bg-amber-500/12 text-amber-200',
};

export function FreeAgentMarketModal({
  onClose,
  editLocked = false,
}: FreeAgentMarketModalProps) {
  const { state, signAlwaysFaPlayer } = useGame();
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [pendingSign, setPendingSign] = useState<AlwaysFaListing | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);

  useModalEscape(() => {
    if (pendingSign) {
      setPendingSign(null);
      setSelectedReleaseId(null);
    } else {
      onClose();
    }
  }, !inspectedPlayer);

  const season = state.season;
  const listings = useMemo(
    () => (season ? getAlwaysFaMarketListings(season) : []),
    [season],
  );

  const filteredListings = useMemo(
    () =>
      posFilter === 'ALL'
        ? listings
        : listings.filter((item) => item.player.position === posFilter),
    [listings, posFilter],
  );

  const totalSquadCount = useMemo(
    () => countSquadPlayers(state.starters, state.bench),
    [state.starters, state.bench],
  );
  const gkCount = useMemo(
    () => countSquadGoalkeepers(state.starters, state.bench),
    [state.starters, state.bench],
  );

  const squadList = useMemo(() => {
    const items: Array<{ player: Player; roleLabel: string; isStarter: boolean }> = [];
    state.starters.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `선발 #${idx + 1}`, isStarter: true });
    });
    state.bench.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `벤치 #${idx + 1}`, isStarter: false });
    });
    return items.sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? 1 : -1;
      return a.player.ovr - b.player.ovr;
    });
  }, [state.starters, state.bench]);

  if (!season) return null;

  const usedCount = season.faSigningsUsed ?? 0;
  const remainingSignings = Math.max(0, MAX_ALWAYS_FA_SIGNINGS_PER_SEASON - usedCount);
  const cashM = season.budgetState?.transferCashM ?? 0;
  const needsRelease = totalSquadCount >= 16;
  const nextRotRound = season.alwaysFaMarket?.nextRotationRound ?? null;
  const recentlyReleasedCount = listings.filter((l) => l.isRecentlyReleased).length;

  const handleSelectListing = (item: AlwaysFaListing) => {
    if (editLocked || remainingSignings <= 0) return;
    if (cashM < item.signingBonusM) return;

    if (!needsRelease) {
      signAlwaysFaPlayer(item.player.id);
      setStatusMessage(
        `${item.player.name} 영입 완료 (${item.signingBonusM === 0 ? '비상 €0' : `계약금 €${item.signingBonusM}M`})`,
      );
      return;
    }

    setPendingSign(item);
    setSelectedReleaseId(null);
  };

  const handleConfirmSwapSign = () => {
    if (!pendingSign || !selectedReleaseId) return;
    const rel = squadList.find((x) => x.player.id === selectedReleaseId)?.player;
    signAlwaysFaPlayer(pendingSign.player.id, selectedReleaseId);
    setStatusMessage(
      `${pendingSign.player.name} 영입 완료 (${pendingSign.signingBonusM === 0 ? '비상 €0' : `계약금 €${pendingSign.signingBonusM}M`})${rel ? ` · ${rel.name} 선수 FA 시장([최근 방출]) 이동` : ''}`,
    );
    setPendingSign(null);
    setSelectedReleaseId(null);
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="always-fa-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !inspectedPlayer) {
          onClose();
        }
      }}
    >
      <ModalBodyLock active />
      <div className="modal-panel flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden break-keep">
        {/* Header */}
        <div className="modal-header sm:px-5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="always-fa-modal-title" className="modal-title text-sm sm:text-base">
                상시 자유계약(FA) 시장
              </h2>
              <span
                className={`hud-chip tabular-nums whitespace-nowrap ${
                  remainingSignings > 0
                    ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                }`}
              >
                시즌 한도 {usedCount} / {MAX_ALWAYS_FA_SIGNINGS_PER_SEASON}명
              </span>
              {recentlyReleasedCount > 0 && (
                <span className="hud-chip border-amber-400/45 bg-amber-500/15 text-amber-200 tabular-nums whitespace-nowrap">
                  최근 방출 {recentlyReleasedCount}명
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                <Coins className="w-3 h-3" />
                보유 예산 €{cashM}M
              </span>
              <span>·</span>
              <span>스쿼드 {totalSquadCount}/16명 (GK {gkCount})</span>
              {nextRotRound !== null && nextRotRound <= season.totalRounds && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <RefreshCw className="w-3 h-3 text-sky-300" />
                    다음 로테이션 {nextRotRound}R
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="modal-close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Concise Rule Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2 text-[10.5px] text-slate-400">
          <span>
            이적료 <strong className="text-white">€0</strong> · 소액 계약금{' '}
            <strong className="text-slate-200">€3~9M</strong> (비상 €0 자원 상시 포함) ·
            우리 팀 방출 선수 최상단 즉시 노출
          </span>
          {(season.budgetState?.ffpTier ?? 0) >= 2 && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3" />
              FFP 2단계 징계 중에도 영입 가능
            </span>
          )}
        </div>

        {statusMessage && (
          <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-200">
            {statusMessage}
          </div>
        )}

        {/* Body: Either Swap Selection Step OR Listings Grid */}
        {pendingSign ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-raised px-4 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white">
                  교체 방출할 기존 1군 선수 1명을 선택하세요
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  영입 대상:{' '}
                  <strong className="text-emerald-300">
                    {pendingSign.player.name} ({pendingSign.player.mainPositions[0] ?? pendingSign.player.position} · OVR {pendingSign.player.ovr})
                  </strong>{' '}
                  ·{' '}
                  {pendingSign.signingBonusM === 0
                    ? '비상 자원 €0'
                    : `계약금 €${pendingSign.signingBonusM}M`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingSign(null);
                  setSelectedReleaseId(null);
                }}
                className="btn-ghost min-h-8 gap-1 px-2.5 text-xs whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                목록으로
              </button>
            </div>

            <div className="modal-scroll flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-1.5">
              {squadList.map(({ player, roleLabel, isStarter }) => {
                const isSoleGkLocked =
                  player.position === 'GK' &&
                  gkCount <= 1 &&
                  pendingSign.player.position !== 'GK';
                const isLoanLocked = Boolean(player.isLoanedIn);
                const disabled = isSoleGkLocked || isLoanLocked;
                const selected = selectedReleaseId === player.id;

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setSelectedReleaseId((prev) =>
                        prev === player.id ? null : player.id,
                      )
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors duration-150 ${
                      disabled
                        ? 'border-line bg-canvas/60 opacity-50 cursor-not-allowed'
                        : selected
                          ? 'border-rose-400/70 bg-rose-500/12 cursor-pointer'
                          : 'border-line bg-canvas hover:border-line-strong hover:bg-hover cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${
                          isStarter
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-line text-slate-400'
                        }`}
                      >
                        {roleLabel}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${POS_BADGE_CLASS[player.position]}`}
                      >
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-xs font-extrabold text-white truncate">
                        {player.name}
                      </span>
                      <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                        {player.isLegend ? (player.classicEra ?? '클래식') : `${getPlayerAge(player)}세`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {isSoleGkLocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          유일 GK
                        </span>
                      )}
                      {isLoanLocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-300 whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          임대
                        </span>
                      )}
                      <span className="font-display text-sm font-black text-slate-100">
                        {player.ovr}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="modal-footer flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] font-semibold text-amber-200/90">
                방출되는 선수는 즉시 FA 시장 최상단([최근 방출])에 등록됩니다.
              </p>
              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSign(null);
                    setSelectedReleaseId(null);
                  }}
                  className="btn-ghost min-h-9 px-3.5 text-xs whitespace-nowrap"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={!selectedReleaseId}
                  onClick={handleConfirmSwapSign}
                  className="btn-primary min-h-9 px-4 text-xs whitespace-nowrap tabular-nums"
                >
                  FA 영입 확정 ({pendingSign.signingBonusM === 0 ? '€0' : `€${pendingSign.signingBonusM}M`})
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Position Filter Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-1">
                {POS_FILTERS.map((f) => {
                  const active = posFilter === f.id;
                  const cnt =
                    f.id === 'ALL'
                      ? listings.length
                      : listings.filter((l) => l.player.position === f.id).length;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPosFilter(f.id)}
                      className={`min-h-8 rounded-md border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-emerald-400/60 bg-emerald-500/15 text-white'
                          : 'border-line bg-canvas text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      {f.label} <span className="opacity-70">{cnt}</span>
                    </button>
                  );
                })}
              </div>

              {remainingSignings <= 0 && (
                <span className="text-[11px] font-bold text-rose-300">
                  이번 시즌 FA 영입 한도(2/2명)를 모두 사용했습니다
                </span>
              )}
            </div>

            {/* FA Player List */}
            <div className="modal-scroll flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-2">
              {filteredListings.length === 0 ? (
                <div className="empty-state py-10 text-xs">
                  선택한 포지션에 등록된 자유계약 선수가 없습니다.
                </div>
              ) : (
                filteredListings.map((item) => {
                  const {
                    player,
                    signingBonusM,
                    isEmergencyFree,
                    isRecentlyReleased,
                    isRareVeteran,
                  } = item;
                  const age = getPlayerAge(player);
                  const canAfford = cashM >= signingBonusM;
                  const canSign = !editLocked && remainingSignings > 0 && canAfford;

                  return (
                    <div
                      key={player.id}
                      className={`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border p-3 transition-colors duration-150 ${
                        isRecentlyReleased
                          ? 'border-amber-400/45 bg-raised'
                          : isEmergencyFree
                            ? 'border-emerald-500/35 bg-canvas'
                            : 'border-line bg-canvas hover:border-line-strong'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isRecentlyReleased && (
                            <span className="rounded border border-amber-400/55 bg-amber-500/18 px-1.5 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                              최근 방출
                            </span>
                          )}
                          {isEmergencyFree && (
                            <span className="rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-px text-[9.5px] font-black text-emerald-200 whitespace-nowrap">
                              비상 €0
                            </span>
                          )}
                          {isRareVeteran && (
                            <span className="rounded border border-sky-400/45 bg-sky-500/15 px-1.5 py-px text-[9.5px] font-black text-sky-200 whitespace-nowrap">
                              베테랑 FA
                            </span>
                          )}
                          <span
                            className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${POS_BADGE_CLASS[player.position]}`}
                          >
                            {player.mainPositions[0] ?? player.position}
                          </span>
                          <CountryFlagSvg code={player.nationalityCode} size="xs" />
                          <button
                            type="button"
                            onClick={() => setInspectedPlayer(player)}
                            className="text-xs sm:text-[13px] font-black text-white underline-offset-2 hover:underline truncate cursor-pointer text-left"
                          >
                            {player.name}
                          </button>
                          <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                            {age}세
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-400 tabular-nums">
                          <span>
                            OVR <strong className="text-white">{player.ovr}</strong>
                          </span>
                          <span>·</span>
                          <span>ATT {player.att}</span>
                          <span>MID {player.mid}</span>
                          <span>DEF {player.def}</span>
                          <span>STA {player.stamina}</span>
                          {player.formerClubs && player.formerClubs.length > 0 && (
                            <>
                              <span>·</span>
                              <span className="truncate text-slate-500">
                                전 {player.formerClubs[player.formerClubs.length - 1]}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-line">
                        <div className="text-left sm:text-right tabular-nums">
                          <div className="text-[10px] font-semibold text-slate-500">
                            이적료 €0
                          </div>
                          <div
                            className={`text-xs font-black whitespace-nowrap ${
                              isEmergencyFree
                                ? 'text-emerald-300'
                                : canAfford
                                  ? 'text-white'
                                  : 'text-rose-300'
                            }`}
                          >
                            {isEmergencyFree ? '계약금 €0' : `계약금 €${signingBonusM}M`}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canSign}
                          onClick={() => handleSelectListing(item)}
                          className={`min-h-9 gap-1 px-3.5 text-xs whitespace-nowrap ${
                            canSign ? 'btn-primary' : 'btn-ghost opacity-45'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          {!canAfford
                            ? '예산 부족'
                            : needsRelease
                              ? '교체 영입'
                              : '영입'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="modal-footer justify-between">
              <span className="text-[11px] text-slate-400">
                실존 미할당 선수 풀 기반 · 중복 영입 0% 보장
              </span>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost min-h-9 px-4 text-xs"
              >
                닫기
              </button>
            </div>
          </>
        )}
      </div>

      {inspectedPlayer && (
        <PlayerDetailModal
          player={inspectedPlayer}
          onClose={() => setInspectedPlayer(null)}
        />
      )}
    </div>
  );
}
