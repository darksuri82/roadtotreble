import {
  ArrowRight,
  Check,
  Coins,
  Crown,
  Flame,
  Info,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  calculateTeamRatings,
  computeTradeSwapPreview,
} from '../../engine/chemistryEngine';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  countSquadGoalkeepers,
  countSquadPlayers,
  validateSquad16Integrity,
} from '../../engine/offseasonEngine';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { useGame } from '../../store/GameContext';
import type {
  ExpiringContractReasonType,
  OffseasonExpiringContractItem,
  OffseasonStep,
} from '../../types/dynasty';
import type { Player } from '../../types/player';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { TransferMarketModal } from '../transfer/TransferMarketModal';
import { OffseasonPlayerSaleModal } from './OffseasonPlayerSaleModal';

const STEP_LABELS: { step: OffseasonStep; title: string; short: string }[] = [
  { step: 1, title: '에이징·성장·이적 브리핑', short: '1. 에이징' },
  { step: 2, title: '재정·재계약·FA·코치', short: '2. 재계약' },
  { step: 3, title: '유스 아카데미 콜업', short: '3. 유스' },
  { step: 4, title: '여름 프리시즌 이적·개막', short: '4. 여름/개막' },
];

const EXPIRING_REASON_BADGE: Record<
  ExpiringContractReasonType,
  { cls: string }
> = {
  classic_special: { cls: 'border-amber-400/50 bg-amber-500/18 text-amber-200' },
  midseason_signing: { cls: 'border-sky-400/50 bg-sky-500/18 text-sky-200' },
  core_ace: { cls: 'border-orange-400/50 bg-orange-500/18 text-orange-200' },
  unhappy_backup: { cls: 'border-rose-400/50 bg-rose-500/18 text-rose-200' },
  veteran_last_deal: { cls: 'border-violet-400/50 bg-violet-500/18 text-violet-200' },
};

type SlotRef = { area: 'starter' | 'bench'; index: number };

export function OffseasonWizard() {
  const {
    state,
    chemistry,
    activeTactic,
    offseasonSetStep,
    offseasonDecideExpiringContract,
    offseasonDecideBigClubBid,
    offseasonMarkPlayerListed,
    offseasonSellListedPlayer,
    offseasonSelectStaffCoach,
    offseasonDecideYouth,
    startNextDynastySeason,
  } = useGame();

  const [selectedYouthId, setSelectedYouthId] = useState<string | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [soleGkNotice, setSoleGkNotice] = useState<string | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [saleModalOpen, setSaleModalOpen] = useState(false);

  const season = state.season;
  const dynasty = state.dynasty;
  const off = dynasty?.offseason;

  // Always jump cleanly to top when advancing/returning between offseason steps
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [off?.step]);

  const validSquad = useMemo(
    () =>
      [...state.starters, ...state.bench].filter((p): p is Player => p !== null),
    [state.starters, state.bench],
  );

  const currentStarterAvgOvr = useMemo(() => {
    const sorted = [...validSquad].sort((a, b) => b.ovr - a.ovr).slice(0, 11);
    if (sorted.length === 0) return 0;
    return (
      Math.round(
        (sorted.reduce((s, p) => s + p.ovr, 0) / sorted.length) * 10,
      ) / 10
    );
  }, [validSquad]);

  const staffCoachId =
    off?.selectedStaffCoachId ?? season?.staffCoach?.hiredCoachId ?? null;

  const teamRatings = useMemo(
    () =>
      calculateTeamRatings(
        state.formation,
        state.starters,
        chemistry.total,
        state.manager.traitId,
        chemistry.slotSynergies,
        activeTactic,
        staffCoachId,
      ),
    [
      state.formation,
      state.starters,
      chemistry.total,
      chemistry.slotSynergies,
      state.manager.traitId,
      activeTactic,
      staffCoachId,
    ],
  );

  const selectedYouthCand = useMemo(() => {
    if (!off || !selectedYouthId) return null;
    return (
      off.youthCandidates.find((c) => c.player.id === selectedYouthId) ?? null
    );
  }, [off, selectedYouthId]);

  const selectedReleaseSlot: SlotRef | null = useMemo(() => {
    if (!selectedReleaseId) return null;
    const sIdx = state.starters.findIndex((p) => p?.id === selectedReleaseId);
    if (sIdx !== -1) return { area: 'starter', index: sIdx };
    const bIdx = state.bench.findIndex((p) => p?.id === selectedReleaseId);
    if (bIdx !== -1) return { area: 'bench', index: bIdx };
    return null;
  }, [selectedReleaseId, state.starters, state.bench]);

  const firstEmptySlot: SlotRef | null = useMemo(() => {
    const sIdx = state.starters.findIndex((p) => p === null);
    if (sIdx !== -1) return { area: 'starter', index: sIdx };
    const bIdx = state.bench.findIndex((p) => p === null);
    if (bIdx !== -1) return { area: 'bench', index: bIdx };
    return null;
  }, [state.starters, state.bench]);

  const youthPreview = useMemo(() => {
    if (!selectedYouthCand || off?.youthDecisionDone) return null;
    const totalNow = countSquadPlayers(state.starters, state.bench);
    const isEmptyInsert = totalNow < 16;
    const outSlot = isEmptyInsert ? firstEmptySlot : selectedReleaseSlot;
    if (!outSlot) return null;
    return computeTradeSwapPreview({
      formationId: state.formation,
      starters: state.starters,
      bench: state.bench,
      outSlots: [outSlot],
      inItems: [{ player: selectedYouthCand.player, isFiller: false }],
      tactic: activeTactic,
      managerTraitId: state.manager.traitId,
      staffCoachId,
      ffpChemPenalty: 0,
      beforeChemistry: chemistry,
      beforeRatings: teamRatings,
      cashBeforeM: season?.budgetState?.transferCashM ?? 0,
      cashOfferM: 0,
      allowEmptySlotInsert: isEmptyInsert,
    });
  }, [
    selectedYouthCand,
    off?.youthDecisionDone,
    state.formation,
    state.starters,
    state.bench,
    firstEmptySlot,
    selectedReleaseSlot,
    activeTactic,
    state.manager.traitId,
    staffCoachId,
    chemistry,
    teamRatings,
    season?.budgetState?.transferCashM,
  ]);

  if (!season || !dynasty || !off) return null;

  const cashM = season.budgetState?.transferCashM ?? 0;
  const totalCount = countSquadPlayers(state.starters, state.bench);
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  const integrity = validateSquad16Integrity(state.starters, state.bench);
  const ovrDelta =
    Math.round((currentStarterAvgOvr - off.prevTeamAvgOvr) * 10) / 10;

  const acceptedBidPlayerIds = new Set(
    off.bigClubBids
      .filter((bid) => bid.status === 'accepted')
      .map((bid) => bid.player.id),
  );

  const expiringList: OffseasonExpiringContractItem[] = (
    off.expiringContracts !== undefined
      ? off.expiringContracts
      : off.classicContracts.map((cc) => ({
          player: cc.player,
          reasonType: 'classic_special' as const,
          reasonBadge: '클래식 1시즌 특별 계약',
          loyaltyDiscountPct: 0,
          surchargePct: 0,
          baseMarketValueM: Math.round(cc.renewalCostM * 1.4),
          renewalCostM: cc.renewalCostM,
          decision: cc.decision,
        }))
  ).filter((item) => !acceptedBidPlayerIds.has(item.player.id));

  const decidedContractPlayerIds = new Set(
    expiringList
      .filter((c) => c.decision !== 'pending')
      .map((c) => c.player.id),
  );
  const visibleBigClubBids = off.bigClubBids.filter(
    (bid) =>
      !(bid.status === 'pending' && decidedContractPlayerIds.has(bid.player.id)),
  );

  const pendingExpiringCount = expiringList.filter(
    (c) => c.decision === 'pending',
  ).length;
  const canLeaveStep2 = pendingExpiringCount === 0 && off.staffCoachDecisionDone;

  const handleYouthPitchSlotClick = (
    area: 'starter' | 'bench',
    index: number,
  ) => {
    const clicked = area === 'starter' ? state.starters[index] : state.bench[index];
    if (!clicked) return;
    if (off.youthDecisionDone || totalCount < 16 || !selectedYouthCand) {
      setInspectedPlayer(clicked);
      return;
    }
    const isSoleGkLocked =
      clicked.position === 'GK' &&
      gkCount <= 1 &&
      selectedYouthCand.player.position !== 'GK';
    if (isSoleGkLocked) {
      setSoleGkNotice('팀의 유일한 골키퍼(GK)는 방출할 수 없습니다.');
      return;
    }
    setSoleGkNotice(null);
    setSelectedReleaseId((prev) => (prev === clicked.id ? null : clicked.id));
  };

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-4 py-3 sm:py-5 space-y-4">
      {/* Top Dynasty Offseason HUD + Refined 4-Step Progress Bar */}
      <section className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#131b28] via-[#101723] to-[#0b1018] p-3.5 sm:p-5 space-y-3.5 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="rounded-xl border border-amber-400/35 bg-[#0a0f18] p-1">
                <PixelManagerAvatar
                  avatar={state.manager.avatar}
                  clubPrimaryColor={state.userClub.primaryColor}
                  clubSecondaryColor={state.userClub.secondaryColor}
                  size={38}
                />
              </div>
              <JerseySvg
                primaryColor={state.userClub.primaryColor}
                secondaryColor={state.userClub.secondaryColor}
                pattern={state.userClub.pattern}
                label={state.userClub.shortName}
                size={34}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
                  <Crown className="w-3.5 h-3.5" />
                  왕조 오프시즌 · 시즌 {off.targetSeasonNumber}/3 준비
                </span>
                <span className="text-xs font-bold text-slate-300 truncate">
                  {state.userClub.name} · {state.manager.name} 감독
                </span>
                <InfoHelpButton
                  title="오프시즌 4단계 가이드"
                  label="도움말"
                  align="left"
                  guideTab="legacy"
                  items={[
                    '오프시즌은 노화·은퇴·유지비·이적 협상을 관리하며 다음 시즌 왕조 전력을 재편하는 구간입니다.',
                    'Step 1(에이징·이적 브리핑) → Step 2(재정·클래식·빅클럽 오퍼·수석 코치 교체) → Step 3(유스 아카데미) → Step 4(여름 이적·개막) 순으로 진행합니다.',
                    '개막 전 16명 & GK 최소 1명 규격을 채워야 하며, 자금이 부족하면 Step 4 상단 [무료 백업 긴급 충원]으로 언제든 충원할 수 있습니다.',
                    '새 시즌 개막 시 부상·사기·FFP·훈련장 감쇠는 초기화되고, 각성 완료 선수의 평생 1회 기록은 유지됩니다.',
                  ]}
                />
              </div>
              <h1 className="text-base sm:text-xl font-black text-white break-keep">
                {STEP_LABELS.find((s) => s.step === off.step)?.title}
              </h1>
            </div>
          </div>

          {/* Live Squad Strength & Cash HUD */}
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-700/80 bg-[#0b1018]/90 px-3 py-1.5">
              <span className="text-slate-400">전력 OVR </span>
              <strong className="text-slate-200">
                {off.prevTeamAvgOvr.toFixed(1)} → {currentStarterAvgOvr.toFixed(1)}
              </strong>{' '}
              <span
                className={`font-extrabold ${
                  ovrDelta > 0
                    ? 'text-emerald-400'
                    : ovrDelta < 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                ({ovrDelta > 0 ? `+${ovrDelta.toFixed(1)}` : ovrDelta.toFixed(1)})
              </span>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 font-extrabold text-emerald-300 whitespace-nowrap">
              <Coins className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
              €{cashM}M
            </div>
            <div
              className={`rounded-xl border px-3 py-1.5 font-extrabold whitespace-nowrap ${
                integrity.valid
                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                  : 'border-rose-500/45 bg-rose-500/15 text-rose-200'
              }`}
            >
              <Users className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
              {totalCount}/16명 · GK {gkCount}
            </div>
          </div>
        </div>

        {/* Fixed 4-Step Indicator */}
        <div className="grid grid-cols-4 gap-1.5">
          {STEP_LABELS.map((item) => {
            const isCurrent = off.step === item.step;
            const isDone = off.step > item.step;
            return (
              <div
                key={item.step}
                className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${
                  isCurrent
                    ? 'border-amber-400/60 bg-amber-500/14 text-amber-100 shadow-sm'
                    : isDone
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-slate-800/80 bg-[#0b1018] text-slate-500'
                }`}
              >
                {isDone && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
                <span className="truncate">{item.short}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* ═══════════════ STEP 1: AGING · GROWTH · RETIREMENT & LEAGUE REBUILDING ═══════════════ */}
      {off.step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* User Squad Changes */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h2 className="text-sm font-extrabold text-white truncate">
                    우리 팀 선수단 에이징 · 성장 · 은퇴 리포트
                  </h2>
                  <InfoHelpButton
                    title="Step 1 · 성적 연동 에이징 & 꿈틀 스텝업"
                    align="left"
                    guideTab="legacy"
                    items={[
                      '유망주 성장뿐 아니라 30~31세·32~34세·35세+ 베테랑까지 직전 시즌 평점·출전·공격P·클린시트·중상 이력이 OVR 유지/감소와 은퇴 확률에 직접 반영됩니다.',
                      '직전 시즌 훈련장에서 ⚡꿈틀 전조까지 도달했으나 아쉽게 미각성으로 끝난 선수는 OVR +2~+3 스텝업이 보장됩니다.',
                      '유럽 5대 리그 96개 구단 역시 유망주 성장·잠재력 폭발·대형 이적으로 세대교체를 진행합니다.',
                    ]}
                  />
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  은퇴 {off.agingReport.userRetirements.length}명
                </span>
              </div>

              {off.agingReport.userRetirements.length > 0 && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-rose-200">
                    은퇴 이탈 (빈자리 자동 발생)
                  </div>
                  {off.agingReport.userRetirements.map((r) => (
                    <div
                      key={r.playerId}
                      className="flex items-center justify-between text-xs text-rose-100"
                    >
                      <span className="font-bold">
                        {r.playerName} ({r.position} · {r.newAge}세)
                      </span>
                      <span className="text-[11px] text-rose-300">
                        OVR {r.oldOvr} · {r.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                {[...off.agingReport.userChanges]
                  .filter((c) => !c.retired)
                  .sort(
                    (a, b) =>
                      Math.abs(b.ovrDelta) - Math.abs(a.ovrDelta) ||
                      b.ovrDelta - a.ovrDelta,
                  )
                  .map((c) => (
                    <div
                      key={c.playerId}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                        c.fromPremonition
                          ? 'border-violet-400/50 bg-violet-500/12'
                          : c.ovrDelta > 0
                            ? 'border-emerald-500/30 bg-emerald-500/8'
                            : c.ovrDelta < 0
                              ? 'border-rose-500/30 bg-rose-500/8'
                              : 'border-slate-800 bg-[#0b1018]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-white truncate">
                            {c.playerName}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {c.position} · {c.newAge}세
                          </span>
                          {c.fromPremonition && (
                            <span className="rounded bg-violet-500/25 border border-violet-400/50 px-1 text-[9.5px] font-extrabold text-violet-200 whitespace-nowrap">
                              ⚡꿈틀 보상
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-400 break-keep">
                          {c.reason}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-extrabold">
                          <span className="text-slate-400">{c.oldOvr} → </span>
                          <span className="text-white">{c.newOvr}</span>{' '}
                          <span
                            className={
                              c.ovrDelta > 0
                                ? 'text-emerald-400'
                                : c.ovrDelta < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-500'
                            }
                          >
                            {c.ovrDelta > 0
                              ? `+${c.ovrDelta}`
                              : c.ovrDelta < 0
                                ? `${c.ovrDelta}`
                                : '±0'}
                          </span>
                        </div>
                        {c.newStamina !== c.oldStamina && (
                          <div className="text-[10px] text-slate-500">
                            체력 {c.oldStamina}→{c.newStamina}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* Europe Top 5 Leagues Generation Shift & Transfers */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3.5">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-400" />
                유럽 5대 리그 세대교체 · 이적 브리핑
              </h2>

              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-emerald-300">
                  🌟 타팀 유망주 폭풍 성장 & 잠재력 폭발
                </div>
                {off.agingReport.worldYouthBreakouts.length === 0 ? (
                  <p className="text-xs text-slate-500">주요 급성장 기록 없음</p>
                ) : (
                  <div className="space-y-1">
                    {off.agingReport.worldYouthBreakouts.slice(0, 6).map((b) => (
                      <div
                        key={`wb-${b.playerId}`}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1018] px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-white">
                            {b.playerName}
                          </span>{' '}
                          <span className="text-[10.5px] text-slate-400">
                            ({b.clubName} · {b.newAge}세)
                          </span>
                          {b.isAiBreakout && (
                            <span className="ml-1 rounded bg-amber-500/20 px-1 text-[9px] font-extrabold text-amber-300">
                              폭풍 성장
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-emerald-400 tabular-nums shrink-0">
                          {b.oldOvr}→{b.newOvr} (+{b.ovrDelta})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-sky-300">
                  🔄 유럽 5대 리그 오프시즌 주요 영입
                </div>
                <div className="space-y-1">
                  {off.agingReport.aiTransfers.slice(0, 6).map((t) => (
                    <div
                      key={`ait-${t.playerId}-${t.toClubName}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1018] px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-white">
                          {t.playerName}
                        </span>{' '}
                        <span className="text-[10.5px] text-slate-400">
                          ({t.fromClubName} → {t.toClubName})
                        </span>
                      </div>
                      <span className="font-bold text-sky-300 tabular-nums shrink-0">
                        OVR {t.ovr} · €{t.feeM}M
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {off.agingReport.worldNotableRetirements.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold text-slate-400">
                    👋 유럽 주요 베테랑 은퇴
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {off.agingReport.worldNotableRetirements
                      .slice(0, 6)
                      .map((r) => (
                        <span
                          key={`wr-${r.playerId}`}
                          className="rounded-md border border-slate-800 bg-[#0b1018] px-2 py-0.5 text-[10.5px] text-slate-300"
                        >
                          {r.playerName} ({r.clubName}, {r.newAge}세)
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => offseasonSetStep(2)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
            >
              Step 2 · 재정 정산 · 재계약 & 수석 코치로
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 2: FINANCE · CLASSICS · BIG CLUB BIDS · STAFF COACH ═══════════════ */}
      {off.step === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Finance Settlement Card */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                <h2 className="text-sm font-extrabold text-white">
                  직전 시즌 재정 정산 · 상금 · 티켓 · 경영
                </h2>
                <InfoHelpButton
                  title="Step 2 · 3대 구단 수익 · 재계약/FA 이탈 · 수석 코치"
                  align="left"
                  guideTab="legacy"
                  items={[
                    '대회 상금(리그·컵·UCL 리그 페이즈+토너먼트) + 홈 구장 티켓·관중 흥행 수익 + 시즌 중 경영·스폰서 이연 손익이 한 번에 정산됩니다.',
                    '경영 이벤트 적자는 정산 자금(부족 시 이월 잔금)에서 실제 차감되지만 최종 자금은 €0M 하한으로 보호됩니다.',
                    '매 오프시즌 핵심 에이스·이적생·베테랑·클래식 등 3~5명의 계약이 만료되며, 성골 유스·21세 이하/OVR 80 이하·유일 GK는 면제 보호됩니다.',
                    '직접 키워 각성시킨 선수는 유지비 50% 감면 + 재계약 충성도 -30% 할인을 받습니다.',
                  ]}
                />
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-300">
                  <span>리그 순위 상금 ({off.finance.leagueRank}위)</span>
                  <strong className="text-emerald-300">
                    +€{off.finance.leaguePrizeM}M
                  </strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>자국 컵 상금</span>
                  <strong
                    className={
                      off.finance.cupPrizeM > 0
                        ? 'text-emerald-300'
                        : 'text-slate-500'
                    }
                  >
                    +€{off.finance.cupPrizeM}M
                  </strong>
                </div>
                <div className="flex justify-between gap-2 text-slate-300">
                  <span className="truncate">
                    UEFA 챔피언스리그 상금
                    {off.finance.uclPrizeM > 0 &&
                    typeof off.finance.uclLeaguePhaseBonusM === 'number' &&
                    typeof off.finance.uclKnockoutPrizeM === 'number' ? (
                      <span className="ml-1 text-[10.5px] text-slate-400">
                        (LP {off.finance.uclLeaguePhaseBonusM} + 토너먼트 {off.finance.uclKnockoutPrizeM})
                      </span>
                    ) : null}
                  </span>
                  <strong
                    className={
                      off.finance.uclPrizeM > 0
                        ? 'text-emerald-300 shrink-0'
                        : 'text-slate-500 shrink-0'
                    }
                  >
                    +€{off.finance.uclPrizeM}M
                  </strong>
                </div>
                <div className="flex justify-between text-[11.5px] font-bold text-emerald-200/90 pt-0.5">
                  <span>대회 상금 소계</span>
                  <span>+€{off.finance.totalPrizeM}M</span>
                </div>

                {/* v11.4.0 Matchday / Ticket Revenue Row */}
                {typeof off.finance.matchdayRevenueM === 'number' &&
                  off.finance.matchdayRevenueM > 0 && (
                    <div className="rounded-lg border border-amber-400/25 bg-amber-500/8 px-2.5 py-2 space-y-1">
                      <div className="flex justify-between text-amber-200 font-bold">
                        <span>🎟️ 티켓 · 관중 흥행 수익</span>
                        <strong className="text-emerald-300">
                          +€{off.finance.matchdayRevenueM}M
                        </strong>
                      </div>
                      {off.finance.matchdayBreakdown && (
                        <div className="text-[10.5px] text-slate-300/90 leading-relaxed break-keep">
                          평균 관중률 {off.finance.matchdayBreakdown.avgAttendancePct}% · 홈 매진{' '}
                          {off.finance.matchdayBreakdown.selloutCount}회 · 빅매치 +€
                          {off.finance.matchdayBreakdown.bigMatchBonusM}M · 화력{' '}
                          {off.finance.matchdayBreakdown.attackEntertainmentBonusM >= 0
                            ? `+€${off.finance.matchdayBreakdown.attackEntertainmentBonusM}M`
                            : `-€${Math.abs(off.finance.matchdayBreakdown.attackEntertainmentBonusM)}M`}{' '}
                          · 스타 +€{off.finance.matchdayBreakdown.starPowerBonusM}M
                          {off.finance.matchdayBreakdown.commercialTicketDeltaM !== 0 && (
                            <span
                              className={
                                off.finance.matchdayBreakdown.commercialTicketDeltaM > 0
                                  ? ' text-emerald-300'
                                  : ' text-rose-300'
                              }
                            >
                              {' '}
                              · 경영{' '}
                              {off.finance.matchdayBreakdown.commercialTicketDeltaM > 0
                                ? `+€${off.finance.matchdayBreakdown.commercialTicketDeltaM}M`
                                : `-€${Math.abs(off.finance.matchdayBreakdown.commercialTicketDeltaM)}M`}
                            </span>
                          )}
                          {off.finance.matchdayBreakdown.squadIdentityPenaltyM < 0 &&
                            off.finance.matchdayBreakdown.squadIdentityPenaltyReason && (
                              <span className="block text-rose-300 font-semibold mt-0.5">
                                ⚠ {off.finance.matchdayBreakdown.squadIdentityPenaltyReason}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  )}

                {/* v11.4.0 Deferred Commercial / Sponsor / Investment P&L Row */}
                {((off.finance.commercialDecisionLogs?.length ?? 0) > 0 ||
                  (off.finance.commercialRevenueM ?? 0) !== 0) && (
                  <div
                    className={`rounded-lg border px-2.5 py-2 space-y-1 ${
                      (off.finance.commercialRevenueM ?? 0) >= 0
                        ? 'border-sky-500/25 bg-sky-500/8'
                        : 'border-rose-500/35 bg-rose-500/10'
                    }`}
                  >
                    <div className="flex justify-between font-bold">
                      <span className="text-slate-200">
                        💼 스폰서 · 구단 경영 이연 정산 (
                        {off.finance.commercialDecisionLogs?.length ?? 0}건)
                      </span>
                      <strong
                        className={
                          (off.finance.commercialRevenueM ?? 0) > 0
                            ? 'text-emerald-300'
                            : (off.finance.commercialRevenueM ?? 0) < 0
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }
                      >
                        {(off.finance.commercialRevenueM ?? 0) >= 0
                          ? `+€${off.finance.commercialRevenueM ?? 0}M`
                          : `-€${Math.abs(off.finance.commercialRevenueM ?? 0)}M`}
                      </strong>
                    </div>
                    {off.finance.commercialDecisionLogs &&
                      off.finance.commercialDecisionLogs.length > 0 && (
                        <div className="space-y-0.5 pt-0.5 border-t border-slate-800/70">
                          {off.finance.commercialDecisionLogs.map((log) => (
                            <div
                              key={log.id}
                              className="flex items-center justify-between gap-2 text-[10.5px] text-slate-300"
                            >
                              <span className="truncate">
                                {log.round}R · {log.eventTitle}
                              </span>
                              <span
                                className={`shrink-0 font-bold ${
                                  log.deferredCashDeltaM > 0
                                    ? 'text-emerald-300'
                                    : log.deferredCashDeltaM < 0
                                      ? 'text-rose-300'
                                      : 'text-slate-400'
                                }`}
                              >
                                {log.deferredCashDeltaM > 0
                                  ? `+€${log.deferredCashDeltaM}M`
                                  : log.deferredCashDeltaM < 0
                                    ? `-€${Math.abs(log.deferredCashDeltaM)}M`
                                    : '€0M'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                <div className="border-t border-slate-800 my-1.5" />
                <div className="flex justify-between text-slate-300">
                  <span>16인 스쿼드 유지비 (직전 시즌 기준 18%)</span>
                  <strong className="text-rose-300">
                    -€{off.finance.rawSquadUpkeepM}M
                  </strong>
                </div>
                {off.finance.awakeningUpkeepDiscountM > 0 && (
                  <div className="flex justify-between text-violet-200">
                    <span>🔥 직접 각성 육성 유지비 50% 감면</span>
                    <strong className="text-emerald-300">
                      +€{off.finance.awakeningUpkeepDiscountM}M 절감
                    </strong>
                  </div>
                )}
                <div className="flex justify-between text-[11.5px] font-bold text-rose-200/90 pt-0.5">
                  <span>최종 유지비</span>
                  <span>-€{off.finance.finalSquadUpkeepM}M</span>
                </div>
                <div className="border-t border-slate-800 my-1.5" />
                <div className="flex justify-between text-sm font-extrabold">
                  <span className="text-white">오프시즌 순유입 현금</span>
                  <span
                    className={
                      off.finance.wasDeficit
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }
                  >
                    +€{off.finance.netOffseasonCashM}M
                    {off.finance.wasDeficit
                      ? ' (적자 0M 하한 보호)'
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-400">
                  <span>직전 시즌 이월 잔금</span>
                  <strong className="text-slate-200">
                    +€{off.finance.carryOverCashBeforeM}M
                  </strong>
                </div>
                {(off.finance.commercialDeficitDeductedFromCarryM ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-rose-300">
                    <span>경영 투자 적자 이월금 차감</span>
                    <strong>
                      -€{off.finance.commercialDeficitDeductedFromCarryM}M
                    </strong>
                  </div>
                )}
                <div className="flex justify-between text-xs text-slate-400">
                  <span>정산 직후 시작 자금 (이월 상한 €400M)</span>
                  <strong className="text-slate-200">
                    €{off.finance.totalCashAfterM}M
                  </strong>
                </div>
                {cashM !== off.finance.totalCashAfterM && (
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>재계약 · 매각 정산 변동</span>
                    <strong
                      className={
                        cashM - off.finance.totalCashAfterM >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }
                    >
                      {cashM - off.finance.totalCashAfterM >= 0 ? '+' : '-'}€
                      {Math.abs(cashM - off.finance.totalCashAfterM)}M
                    </strong>
                  </div>
                )}
                <div className="flex justify-between text-xs font-bold text-slate-200 pt-1 border-t border-slate-800/80">
                  <span>현재 가용 여름 이적 자금</span>
                  <strong className="text-emerald-300">€{cashM}M</strong>
                </div>
              </div>
            </section>

            {/* Expiring Contracts (Renewal vs FA Release) & Big Club Bids */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  계약 만료 협상 (재계약 / FA 이탈) & 빅클럽 오퍼
                </h2>
                <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
                  {pendingExpiringCount > 0 && (
                    <span className="rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-amber-200 whitespace-nowrap">
                      미결정 {pendingExpiringCount}/{expiringList.length}명
                    </span>
                  )}
                  <span className="rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 text-emerald-300 whitespace-nowrap">
                    잔여 €{cashM}M
                  </span>
                </div>
              </div>

              {expiringList.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400 break-keep">
                    재계약을 포기해 FA로 보낸 선수는 유럽 5대 리그 경쟁 구단에 실제 입단해 다음 시즌 적으로 돌아옵니다.
                    (성골 유스 · 21세 이하/OVR 80 이하 · 유일 GK는 면제 보호)
                  </p>
                  {expiringList.map((item) => {
                    const age = getPlayerAge(item.player);
                    const badgeStyle =
                      EXPIRING_REASON_BADGE[item.reasonType]?.cls ??
                      'border-amber-400/50 bg-amber-500/18 text-amber-200';
                    const canAfford = cashM >= item.renewalCostM;
                    const cashAfterRenew = cashM - item.renewalCostM;

                    return (
                      <div
                        key={item.player.id}
                        className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                          item.decision === 'renewed'
                            ? 'border-emerald-500/35 bg-emerald-500/8'
                            : item.decision === 'released'
                              ? 'border-rose-500/35 bg-rose-500/8'
                              : 'border-amber-400/35 bg-[#121926]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectedPlayer(item.player)}
                                className="font-black text-white hover:text-amber-300 transition cursor-pointer"
                              >
                                {item.player.name}
                              </button>
                              <span className="rounded bg-slate-800 px-1.5 py-px font-mono text-[10px] font-bold text-slate-200">
                                {item.player.position} · OVR {item.player.ovr} · {age}세
                              </span>
                              <span
                                className={`rounded border px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap ${badgeStyle}`}
                              >
                                {item.reasonBadge}
                              </span>
                              {item.loyaltyDiscountPct > 0 && (
                                <span className="rounded border border-emerald-400/55 bg-emerald-500/20 px-1.5 py-px text-[10px] font-black text-emerald-200 whitespace-nowrap">
                                  충성도 -{item.loyaltyDiscountPct}%
                                </span>
                              )}
                              {item.surchargePct > 0 && (
                                <span className="rounded border border-rose-400/55 bg-rose-500/20 px-1.5 py-px text-[10px] font-black text-rose-200 whitespace-nowrap">
                                  출전 불만 +{item.surchargePct}%
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-slate-400 break-keep">
                              추정 시장가 €{item.baseMarketValueM}M · 재계약 요구 €{item.renewalCostM}M
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-[10px] text-slate-400">재계약 요구액</div>
                            <div className="text-sm font-black text-amber-300">
                              €{item.renewalCostM}M
                            </div>
                          </div>
                        </div>

                        {item.decision === 'pending' ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                            <span className="text-[10.5px] text-slate-400 tabular-nums">
                              {canAfford
                                ? `재계약 시 잔여 자금: €${cashAfterRenew}M`
                                : `자금 부족 (필요 €${item.renewalCostM}M / 보유 €${cashM}M)`}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!canAfford}
                                onClick={() =>
                                  offseasonDecideExpiringContract(
                                    item.player.id,
                                    'renewed',
                                  )
                                }
                                className="rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-300 disabled:opacity-35 cursor-pointer whitespace-nowrap"
                              >
                                재계약 확정 (-€{item.renewalCostM}M)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  offseasonDecideExpiringContract(
                                    item.player.id,
                                    'released',
                                  )
                                }
                                className="rounded-lg border border-rose-500/45 bg-rose-950/50 px-3 py-1.5 text-[11px] font-extrabold text-rose-200 hover:bg-rose-900/60 cursor-pointer whitespace-nowrap"
                              >
                                FA로 떠나보내기
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-[11px] font-extrabold">
                            {item.decision === 'renewed' ? (
                              <span className="text-emerald-300">
                                ✓ 재계약 확정 (-€{item.renewalCostM}M) · 잔류 완료
                              </span>
                            ) : (
                              <span className="text-rose-300">
                                {item.signedByClubName
                                  ? `⚡ FA 이탈 완료 → ${item.signedByClubName} 입단 확정!`
                                  : '✓ FA 방출 완료 (스쿼드 빈자리 발생)'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  이번 오프시즌 계약 만료 대상 선수가 없습니다.
                </p>
              )}

              {visibleBigClubBids.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-[11px] font-bold text-sky-300">
                    빅클럽 에이스 현금 매각 오퍼 (수락 시 해당 구단으로 이적)
                  </div>
                  {visibleBigClubBids.map((bid) => (
                    <div
                      key={bid.id}
                      className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-2.5 space-y-2 text-xs"
                    >
                      <p className="text-slate-200 break-keep">{bid.pitch}</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {bid.player.name} (OVR {bid.player.ovr}) · 시장가 €
                          {bid.marketValueM}M
                        </span>
                        {bid.status === 'pending' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                offseasonDecideBigClubBid(bid.id, 'accepted')
                              }
                              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                            >
                              매각 수락 (+€{bid.offerCashM}M)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                offseasonDecideBigClubBid(bid.id, 'rejected')
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              거절
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-extrabold text-emerald-300">
                            {bid.status === 'accepted'
                              ? `✓ €${bid.offerCashM}M 매각 완료`
                              : '오퍼 거절'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  이번 오프시즌에 도착한 빅클럽 현금 오퍼가 없습니다.
                </p>
              )}

              {/* Proactive User Player Sale Listing Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800/90">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                    <Tag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>우리 팀 선수 매물 등록 · 현금 매각</span>
                    {(off.listedSoldPlayerIds?.length ?? 0) > 0 && (
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-px text-[10px] font-black text-emerald-300 tabular-nums">
                        {off.listedSoldPlayerIds!.length}명 매각
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 break-keep">
                    선수를 매물로 올리면 예상 몸값 기준으로 유럽 구단들의 현금 오퍼가 도착합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSaleModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Tag className="w-3.5 h-3.5" />
                  선수 판매
                </button>
              </div>
            </section>
          </div>

          {/* Season Staff Coach Replacement */}
          <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                시즌 {off.targetSeasonNumber} 수석 코치 신규 선임 (직전 코치 계약 만료)
              </h2>
              <button
                type="button"
                onClick={() => offseasonSelectStaffCoach(null)}
                className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                선임 건너뛰기
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {off.offeredStaffCoachIds.map((cid) => {
                const coach = getStaffCoachById(cid);
                if (!coach) return null;
                const picked = off.selectedStaffCoachId === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => offseasonSelectStaffCoach(cid)}
                    className={`flex items-start gap-3 rounded-xl border p-3 text-left transition cursor-pointer ${
                      picked
                        ? 'border-emerald-400 bg-emerald-500/15'
                        : 'border-slate-800 bg-[#0b1018] hover:border-slate-600'
                    }`}
                  >
                    <div className="rounded-lg border border-slate-700 bg-[#121923] p-1 shrink-0">
                      <PixelManagerAvatar
                        avatar={coach.avatar}
                        clubPrimaryColor={coach.clubPrimaryColor}
                        clubSecondaryColor={coach.clubSecondaryColor}
                        size={36}
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-white">
                          {coach.name}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-px text-[9.5px] font-bold text-slate-300">
                          {coach.categoryLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-emerald-300">
                        {coach.shortBadge}
                      </div>
                      <p className="text-[10.5px] text-slate-400 break-keep">
                        {coach.effectSummary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => offseasonSetStep(1)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              ← Step 1
            </button>
            <button
              type="button"
              disabled={!canLeaveStep2}
              onClick={() => offseasonSetStep(3)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {!canLeaveStep2
                ? pendingExpiringCount > 0
                  ? `계약 만료 ${pendingExpiringCount}명 결정을 먼저 완료하세요`
                  : '수석 코치를 먼저 선택하세요'
                : 'Step 3 · 유스 아카데미 콜업으로'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 3: YOUTH ACADEMY CALL-UP + LIVE PITCHBOARD ═══════════════ */}
      {off.step === 3 && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h2 className="text-sm font-extrabold text-white">
                    유스 아카데미 성골 원석 콜업 (무료 · 1명 승격 또는 건너뛰기)
                  </h2>
                  <InfoHelpButton
                    title="Step 3 · 성골 유스 콜업 & 포메이션 프리뷰"
                    align="left"
                    guideTab="legacy"
                    items={[
                      '17~18세 성골 유스 원석 3명 중 1명을 무료로 승격하거나 건너뛸 수 있습니다.',
                      '유스 카드를 클릭하면 좌측 피치에서 포지션 적합도·감독 궁합·시너지 변화를 바로 가늠할 수 있습니다.',
                      '16명 만석 상태에서는 피치/벤치 위 선수를 직접 클릭하거나 하단 목록에서 방출 대상 1명을 고른 뒤 확정하세요(유일 GK 방출 불가).',
                    ]}
                  />
                </div>
                <p className="text-xs text-slate-400 mt-0.5 break-keep">
                  유스 후보를 눌러 내 포메이션과 시너지·나이를 비교해 보세요.
                  {totalCount >= 16 && !off.youthDecisionDone
                    ? ' (16명 만석: 피치/벤치 선수를 직접 클릭해 방출 대상 선택)'
                    : ''}
                </p>
              </div>
              {!off.youthDecisionDone && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYouthId(null);
                    setSelectedReleaseId(null);
                    setSoleGkNotice(null);
                    offseasonDecideYouth(null);
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  이번 시즌 콜업 건너뛰기
                </button>
              )}
            </div>

            {/* PC Split (7 cols PitchBoard + 5 cols Youth Cards) / Mobile Stacked */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left: Live PitchBoard with Synergy, Effective OVR, Age & Direct Release Click */}
              <div className="lg:col-span-7 space-y-2.5">
                {(() => {
                  const usePreview = Boolean(youthPreview?.isActive);
                  const activeRatings = usePreview
                    ? youthPreview!.afterRatings
                    : teamRatings;
                  const activeChem = usePreview
                    ? youthPreview!.afterChemistry
                    : chemistry;
                  return (
                    <>
                      <PitchBoard
                        formation={state.formation}
                        starters={
                          usePreview
                            ? youthPreview!.previewStarters
                            : state.starters
                        }
                        bench={
                          usePreview ? youthPreview!.previewBench : state.bench
                        }
                        chemistry={activeChem}
                        baselineStarters={usePreview ? state.starters : null}
                        managerTraitId={state.manager.traitId}
                        tactic={activeTactic}
                        staffCoachId={staffCoachId}
                        selectedSlot={usePreview ? null : selectedReleaseSlot}
                        previewSlotKeys={
                          usePreview ? youthPreview!.previewSlotKeys : undefined
                        }
                        selectedTone="rose"
                        onSlotClick={handleYouthPitchSlotClick}
                        onInspectPlayer={(p) => setInspectedPlayer(p)}
                        compact
                        showBench
                        showChemBreakdown={false}
                        showChemLegend
                        headerLabel={
                          usePreview && selectedYouthCand
                            ? `${state.userClub.name} · 유스 프리뷰 (${selectedYouthCand.player.name})`
                            : `${state.userClub.name} (${totalCount}/16명)`
                        }
                        headerRight={
                          <span className="font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                            A <strong className="text-white">{activeRatings.effectiveAtt}</strong> · M{' '}
                            <strong className="text-white">{activeRatings.effectiveMid}</strong> · D{' '}
                            <strong className="text-white">{activeRatings.effectiveDef}</strong>
                          </span>
                        }
                        slotExtraMeta={(_, __, player) => {
                          const age = player.isLegend
                            ? null
                            : getPlayerAge(player);
                          const isSoleGk =
                            totalCount >= 16 &&
                            selectedYouthCand &&
                            !off.youthDecisionDone &&
                            player.position === 'GK' &&
                            gkCount <= 1 &&
                            selectedYouthCand.player.position !== 'GK';
                          return (
                            <span className="inline-flex items-center gap-0.5 text-[8.5px] font-bold text-slate-400 leading-none tabular-nums">
                              {player.isYouthAcademy ? '🌱' : ''}
                              {age !== null ? `${age}세` : player.classicEra ?? 'FA'}
                              {isSoleGk ? ' 🔒' : ''}
                            </span>
                          );
                        }}
                      />
                      {youthPreview?.isActive && selectedYouthCand && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] tabular-nums">
                          <span className="font-bold text-emerald-200 break-keep">
                            🌱 {selectedYouthCand.player.name} ({selectedYouthCand.player.position} · OVR {selectedYouthCand.player.ovr}) 투입 프리뷰
                          </span>
                          <div className="flex items-center gap-2 font-mono font-extrabold">
                            <span
                              className={
                                youthPreview.chemDelta > 0
                                  ? 'text-emerald-300'
                                  : youthPreview.chemDelta < 0
                                    ? 'text-rose-300'
                                    : 'text-slate-300'
                              }
                            >
                              케미 {youthPreview.chemDelta > 0 ? '+' : ''}
                              {youthPreview.chemDelta}
                            </span>
                            <span
                              className={
                                youthPreview.ovrDelta > 0
                                  ? 'text-emerald-300'
                                  : youthPreview.ovrDelta < 0
                                    ? 'text-rose-300'
                                    : 'text-slate-300'
                              }
                            >
                              OVR {youthPreview.ovrDelta > 0 ? '+' : ''}
                              {youthPreview.ovrDelta.toFixed(1)}
                            </span>
                          </div>
                        </div>
                      )}
                      {soleGkNotice && (
                        <div className="rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 text-[11px] font-bold text-rose-200">
                          🔒 {soleGkNotice}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Right: 3 Youth Candidates + Release Confirm */}
              <div className="lg:col-span-5 space-y-2.5">
                {off.youthCandidates.map((cand) => {
                  const isSelected = selectedYouthId === cand.player.id;
                  const isSigned = off.signedYouthPlayerId === cand.player.id;
                  const tierColor =
                    cand.tier === 'generational'
                      ? 'border-amber-400/60 bg-amber-500/12'
                      : cand.tier === 'elite'
                        ? 'border-violet-400/50 bg-violet-500/12'
                        : cand.tier === 'prospect'
                          ? 'border-emerald-500/40 bg-emerald-500/8'
                          : cand.tier === 'rotation'
                            ? 'border-sky-500/35 bg-sky-500/8'
                            : 'border-slate-700 bg-[#0b1018]';

                  return (
                    <div
                      key={cand.player.id}
                      onClick={() => {
                        if (off.youthDecisionDone) return;
                        setSelectedYouthId(cand.player.id);
                        setSoleGkNotice(null);
                      }}
                      className={`rounded-2xl border p-3 space-y-2 transition cursor-pointer ${tierColor} ${
                        isSelected ? 'ring-2 ring-emerald-400' : 'hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-extrabold text-amber-300">
                            {cand.tierLabel}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-white truncate">
                              {cand.player.name}
                            </span>
                            <button
                              type="button"
                              aria-label={`${cand.player.name} 상세 보기`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedPlayer(cand.player);
                              }}
                              className="flex h-5 w-5 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-400 hover:text-sky-300 cursor-pointer shrink-0"
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {cand.player.mainPositions.join('/')} · {cand.player.age}세
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="font-display text-2xl font-black text-white leading-none">
                            {cand.player.ovr}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-300">
                            포텐 ~{cand.player.potentialCap}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {cand.fitsManager && (
                          <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                            감독 궁합 ✓
                          </span>
                        )}
                        {cand.fillsTeamNeed && (
                          <span className="rounded bg-sky-500/20 border border-sky-400/40 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                            취약 포지션 보강
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-300 break-keep">
                        {cand.scoutHeadline}
                      </p>

                      {off.youthDecisionDone ? (
                        <div className="text-xs font-extrabold text-emerald-300">
                          {isSigned ? '✓ 1군 승격 완료!' : '결정 완료'}
                        </div>
                      ) : totalCount < 16 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            offseasonDecideYouth(cand.player.id);
                          }}
                          className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          빈자리로 즉시 승격 (무료)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedYouthId(cand.player.id);
                            setSelectedReleaseId(null);
                            setSoleGkNotice(null);
                          }}
                          className={`w-full rounded-xl border py-2 text-xs font-extrabold cursor-pointer transition ${
                            isSelected
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                              : 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22'
                          }`}
                        >
                          {isSelected
                            ? '✓ 선택됨 · 좌측 피치/목록에서 방출 선수 클릭'
                            : '승격 선택 (1명 방출 필요)'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Release Selector when Squad is Full (16/16) — synced with direct PitchBoard clicks */}
            {!off.youthDecisionDone && totalCount >= 16 && selectedYouthCand && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-200 break-keep">
                    16명 만석 · 위 피치/벤치 또는 아래 목록에서 방출할 선수 1명을 선택하세요 (유일 GK 방출 불가)
                  </span>
                  <button
                    type="button"
                    disabled={!selectedReleaseId}
                    onClick={() => {
                      if (selectedYouthId && selectedReleaseId) {
                        offseasonDecideYouth(selectedYouthId, selectedReleaseId);
                        setSelectedYouthId(null);
                        setSelectedReleaseId(null);
                        setSoleGkNotice(null);
                      }
                    }}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    {selectedReleaseId
                      ? `${validSquad.find((p) => p.id === selectedReleaseId)?.name ?? ''} 방출 후 승격 확정`
                      : '방출 후 유스 승격 확정'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {validSquad.map((p) => {
                    const isSoleGkLocked =
                      p.position === 'GK' &&
                      gkCount <= 1 &&
                      selectedYouthCand.player.position !== 'GK';
                    const active = selectedReleaseId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={isSoleGkLocked}
                        onClick={() => {
                          setSoleGkNotice(null);
                          setSelectedReleaseId((prev) =>
                            prev === p.id ? null : p.id,
                          );
                        }}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'border-rose-400 bg-rose-500/20 text-white'
                            : 'border-slate-700 bg-[#0b1018] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span className="truncate font-bold">{p.name}</span>
                        <span className="tabular-nums text-[10.5px] shrink-0">
                          {p.position} {p.ovr} · {p.isLegend ? 'FA' : `${getPlayerAge(p)}세`}
                          {isSoleGkLocked ? ' 🔒' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => offseasonSetStep(2)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              ← Step 2
            </button>
            <button
              type="button"
              disabled={!off.youthDecisionDone}
              onClick={() => offseasonSetStep(4)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {!off.youthDecisionDone
                ? '유스 승격 또는 건너뛰기를 선택하세요'
                : 'Step 4 · 여름 프리시즌 이적시장으로'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 4: UNIFIED TRANSFER MARKET + NEW SEASON KICKOFF ═══════════════ */}
      {off.step === 4 && (
        <div className="space-y-4">
          <TransferMarketModal embedded mode="offseason" />

          {/* Kickoff Footer with Strict 16-Man + 1 GK Validation */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-[#111822] p-4 shadow-lg">
            <div className="flex items-center gap-2 text-xs">
              {integrity.valid ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-300">
                  <Check className="w-4 h-4" />
                  16인 스쿼드 & GK {gkCount}명 규격 확인 완료! (시즌 {off.targetSeasonNumber}/3 개막 준비)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-300">
                  <TrendingDown className="w-4 h-4" />
                  {integrity.reason}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => offseasonSetStep(3)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                ← Step 3
              </button>
              <button
                id="start-next-dynasty-season-btn"
                type="button"
                disabled={!integrity.valid || Boolean(off.pendingHijack)}
                onClick={startNextDynastySeason}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-4 h-4" />
                시즌 {off.targetSeasonNumber}/3 왕조 개막하기!
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectedPlayer && (
        <PlayerDetailModal
          player={inspectedPlayer}
          onClose={() => setInspectedPlayer(null)}
        />
      )}

      <OffseasonPlayerSaleModal
        open={saleModalOpen}
        onClose={() => setSaleModalOpen(false)}
        userClub={state.userClub}
        starters={state.starters}
        bench={state.bench}
        cashM={cashM}
        combinedStats={season.allPlayerStats}
        userLeagueId={season.leagueId}
        userLeagueClubs={season.clubs}
        otherLeagues={season.otherLeagues ?? {}}
        listedAttemptedPlayerIds={off.listedAttemptedPlayerIds ?? []}
        listedSoldPlayerIds={off.listedSoldPlayerIds ?? []}
        onMarkListed={offseasonMarkPlayerListed}
        onConfirmSale={offseasonSellListedPlayer}
      />
    </div>
  );
}
