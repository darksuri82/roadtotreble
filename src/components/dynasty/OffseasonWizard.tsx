import {
  ArrowRight,
  Check,
  Coins,
  Info,
  Tag,
  TrendingDown,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  calculateTeamRatings,
  computeTradeSwapPreview,
} from '../../engine/chemistryEngine';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  bidVsMarketLabel,
  countSquadGoalkeepers,
  countSquadPlayers,
  grossSquadUpkeepM,
  shownBaseGateM,
  summerBidPitch,
  validateSquad16Integrity,
} from '../../engine/offseasonEngine';
import { computeSaleNetProceeds } from '../../engine/transferEngine';
import { insertPlayerIntoFluidSquad } from '../../engine/rosterIntegrity';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import {
  filterOffseasonAcademyEvents,
  getYouthScoutReport,
} from '../../engine/youthAcademyEngine';
import { useGame } from '../../store/GameContext';
import type {
  ExpiringContractReasonType,
  OffseasonExpiringContractItem,
  OffseasonStep,
} from '../../types/dynasty';
import type { Player } from '../../types/player';
import { formatDecimal1, formatEuroM, formatSignedDelta1, formatSignedEuroM, round1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { PriceTalkPanel } from '../club/PriceTalkPanel';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { TransferMarketModal } from '../transfer/TransferMarketModal';
import { OffseasonPlayerSaleModal } from './OffseasonPlayerSaleModal';
import { josa } from '../../utils/josa';
import { formatManagerTitle } from '../../utils/managerTitle';

const STEP_LABELS: { step: OffseasonStep; title: string; short: string }[] = [
  { step: 1, title: '선수단 변화 · 이적 소식', short: '1. 선수단' },
  { step: 2, title: '정산 · 재계약 · 수석코치', short: '2. 재계약' },
  { step: 3, title: '유스 아카데미', short: '3. 유스' },
  { step: 4, title: '여름 이적시장 · 개막', short: '4. 이적시장' },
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

  // same measure as last season's figure next to it: the starters' plain average
  const currentStarterAvgOvr = starterAverageOvr(state.starters);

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

  // the empty slot the call-up really lands in (his own line, or an empty bench seat)
  const youthLandingSlot: SlotRef | null = useMemo(() => {
    if (!selectedYouthCand) return null;
    const youthId = selectedYouthCand.player.id;
    const placed = insertPlayerIntoFluidSquad(
      state.starters,
      state.bench,
      selectedYouthCand.player,
      undefined,
      state.formation,
    );
    const sIdx = placed.starters.findIndex((p) => p?.id === youthId);
    if (sIdx !== -1) return state.starters[sIdx] ? null : { area: 'starter', index: sIdx };
    const bIdx = placed.bench.findIndex((p) => p?.id === youthId);
    return bIdx !== -1 && !state.bench[bIdx] ? { area: 'bench', index: bIdx } : null;
  }, [selectedYouthCand, state.starters, state.bench, state.formation]);

  const youthPreview = useMemo(() => {
    if (!selectedYouthCand || off?.youthDecisionDone) return null;
    const totalNow = countSquadPlayers(state.starters, state.bench);
    const isEmptyInsert = totalNow < 16;
    const outSlot = isEmptyInsert ? youthLandingSlot : selectedReleaseSlot;
    if (!outSlot) return null;
    return computeTradeSwapPreview({
      userClubName: state.userClub.name,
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
    state.userClub.name,
    selectedYouthCand,
    off?.youthDecisionDone,
    state.formation,
    state.starters,
    state.bench,
    youthLandingSlot,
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
  const ovrDelta = round1(currentStarterAvgOvr - off.prevTeamAvgOvr);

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
          reasonBadge: '클래식 1시즌 계약',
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
      setSoleGkNotice('하나뿐인 골키퍼는 내보낼 수 없습니다.');
      return;
    }
    setSoleGkNotice(null);
    setSelectedReleaseId((prev) => (prev === clicked.id ? null : clicked.id));
  };

  return (
    <div
      className={`mx-auto px-2.5 sm:px-4 ${
        off.step === 4
          ? 'max-w-[1440px] pt-2.5 pb-5 sm:py-3 space-y-3'
          : 'max-w-6xl pt-3.5 pb-6 sm:py-5 space-y-4'
      }`}
    >
      {/* Top Dynasty Offseason HUD + Refined 4-Step Progress Bar */}
      <section className="relative overflow-hidden rounded-lg border border-amber-500/25 bg-panel">
        <div className={off.step === 4 ? 'p-2.5 sm:p-3.5' : 'p-3.5 sm:p-5'}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="rounded-md border border-amber-400/35 bg-canvas p-1">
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
                <span className="hud-chip border-amber-400/45 bg-amber-500/15 text-[10.5px] text-amber-200">
                  왕조 시즌 {off.targetSeasonNumber}/3 · 오프시즌
                </span>
                <span className="min-w-0 text-[11px] font-bold text-slate-400 break-keep">
                  {state.userClub.name} · {formatManagerTitle(state.manager.name)}
                </span>
                <InfoHelpButton
                  title="오프시즌 4단계"
                  label="도움말"
                  align="left"
                  guideTab="legacy"
                  guideSection="guide-legacy-dynasty"
                  items={[
                    '선수단 변화, 정산과 재계약, 유스, 이적시장 순서로 여름을 보냅니다.',
                    '개막 전에 16명과 GK 1명을 채워야 합니다.',
                    '인원이 모자란데 돈이 없거나 골키퍼가 없으면 이적시장에 [€0으로 FA 급히 데려오기] 버튼이 나옵니다.',
                    '새 시즌에는 부상, 사기, FFP, 훈련장 효율이 처음 상태로 돌아갑니다.',
                    '각성은 선수당 평생 한 번뿐입니다.',
                  ]}
                />
              </div>
              <h1 className="hud-title text-base sm:text-xl font-black">
                {STEP_LABELS.find((s) => s.step === off.step)?.title}
              </h1>
            </div>
          </div>

          {/* Live Squad Strength & Cash HUD */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
            <div className="rounded-md border border-line bg-canvas px-2.5 py-1.5 whitespace-nowrap">
              <span className="text-slate-500">선발 OVR </span>
              <strong className="text-slate-200">
                {formatDecimal1(off.prevTeamAvgOvr)} → {formatDecimal1(currentStarterAvgOvr)}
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
                ({formatSignedDelta1(ovrDelta, '0.0')})
              </span>
            </div>
            <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 font-extrabold text-emerald-300 whitespace-nowrap">
              <Coins className="inline w-3.5 h-3.5 mr-1 -mt-0.5 text-emerald-400" />
              €{cashM}M
            </div>
            <div
              className={`rounded-md border px-2.5 py-1.5 font-extrabold whitespace-nowrap ${
                integrity.valid
                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                  : 'border-rose-500/45 bg-rose-500/10 text-rose-200'
              }`}
            >
              <Users className="inline w-3.5 h-3.5 mr-1 -mt-0.5 opacity-70" />
              {totalCount}/16명 · GK {gkCount}
            </div>
          </div>
        </div>
        </div>

        {/* Fixed 4-Step Indicator */}
        <div className="grid grid-cols-4 border-t border-line">
          {STEP_LABELS.map((item) => {
            const isCurrent = off.step === item.step;
            const isDone = off.step > item.step;
            return (
              <div
                key={item.step}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex min-w-0 items-center justify-center gap-1 border-b-2 px-1.5 py-2.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors duration-150 ${
                  isCurrent
                    ? 'border-emerald-500 text-white'
                    : isDone
                      ? 'border-transparent text-slate-400'
                      : 'border-transparent text-slate-500'
                }`}
              >
                {isDone && <Check className="w-3 h-3 text-slate-500 shrink-0" />}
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
            <section className="rounded-lg border border-line bg-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="hud-title text-sm break-keep leading-snug">
                    내 팀 노화 · 성장
                  </h2>
                  <InfoHelpButton
                    title="1. 노화 · 성장"
                    align="left"
                    guideTab="legacy"
                    guideSection="guide-legacy-dynasty"
                    items={[
                      '지난 시즌 평점, 출전, 공격포인트, 무실점 경기, 중상 여부가 OVR과 은퇴에 영향을 줍니다.',
                      '잘 뛴 30대는 드물게 +1 오릅니다(늦게 핀 꽃). 37~38세도 시즌을 잘 보내면 한 시즌 더 뜁니다.',
                      '⚡꿈틀까지 갔다가 각성하지 못한 선수는 여름에 OVR이 2~3 오릅니다.',
                      '30세부터는 확률입니다. 30~31세는 +1~+2나 유지, 32세부터는 +1이나 노화 방어를 노리고 은퇴 확률이 절반입니다.',
                      '다른 5대 리그 구단도 여름마다 어린 선수가 크고 주축이 바뀝니다.',
                    ]}
                  />
                </div>
                <span className="hud-chip shrink-0">
                  은퇴 {off.agingReport.userRetirements.length}명
                </span>
              </div>

              {off.agingReport.userRetirements.length > 0 && (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/[0.06] p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-rose-200 break-keep">
                    은퇴한 선수
                  </div>
                  {off.agingReport.userRetirements.map((r) => (
                    <div
                      key={r.playerId}
                      className="flex items-center justify-between gap-2 text-xs text-rose-100 tabular-nums"
                    >
                      <span className="min-w-0 break-keep font-bold">
                        {r.playerName} ({r.position} · {r.newAge}세)
                      </span>
                      <span className="shrink-0 text-[11px] text-rose-300 whitespace-nowrap">
                        OVR {r.oldOvr} · {r.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {(off.loanReturns ?? []).length > 0 && (
                <p className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-slate-300 break-keep">
                  <strong className="text-sky-200">임대 종료</strong>{' '}
                  {(off.loanReturns ?? []).map((r) => `${r.playerName} → ${r.clubName}`).join(', ')} 복귀
                </p>
              )}

              <div className="divide-y divide-line">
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
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-white break-keep">
                            {c.playerName}
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                            {c.position} · {c.newAge}세
                          </span>
                          {c.fromPremonition && (
                            <span className="shrink-0 rounded border border-violet-400/50 bg-violet-500/25 px-1 text-[10px] font-extrabold text-violet-200 whitespace-nowrap">
                              ⚡꿈틀 보상
                            </span>
                          )}
                          {c.lateBloom && !c.fromPremonition && (
                            <span className="shrink-0 rounded border border-amber-400/45 bg-amber-500/15 px-1 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                              늦게 핀 꽃
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-slate-500 break-keep">
                          {c.reason}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums whitespace-nowrap">
                        <div className="font-extrabold">
                          <span className="text-slate-500">{c.oldOvr} → </span>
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
                            스태미나 {c.oldStamina}→{c.newStamina}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* Europe Top 5 Leagues Generation Shift & Transfers */}
            <section className="rounded-lg border border-line bg-panel p-4 space-y-3.5">
              <h2 className="hud-title hud-title--gold text-sm">
                5대 리그 소식
              </h2>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-emerald-300 break-keep">
                  다른 팀 유망주 급성장
                </div>
                {off.agingReport.worldYouthBreakouts.length === 0 ? (
                  <p className="empty-state py-3">급성장한 선수 없음</p>
                ) : (
                  <div className="divide-y divide-line">
                    {off.agingReport.worldYouthBreakouts.slice(0, 6).map((b) => (
                      <div
                        key={`wb-${b.playerId}`}
                        className="flex items-center justify-between gap-2 py-1.5 text-xs"
                      >
                        <div className="min-w-0 break-keep">
                          <span className="font-bold text-white">
                            {b.playerName}
                          </span>{' '}
                          <span className="text-[10.5px] text-slate-500">
                            ({b.clubName} · {b.newAge}세)
                          </span>
                          {b.isAiBreakout && (
                            <span className="hud-chip ml-1 border-amber-400/40 bg-amber-500/20 text-[10px] text-amber-300">
                              크게 성장
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-emerald-400 tabular-nums shrink-0 whitespace-nowrap">
                          {b.oldOvr}→{b.newOvr} (+{b.ovrDelta})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-sky-300 break-keep">
                  주요 이적
                </div>
                <div className="divide-y divide-line">
                  {off.agingReport.aiTransfers.slice(0, 6).map((t) => (
                    <div
                      key={`ait-${t.playerId}-${t.toClubName}`}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs"
                    >
                      <div className="min-w-0 break-keep">
                        <span className="font-bold text-white">
                          {t.playerName}
                        </span>{' '}
                        <span className="text-[10.5px] text-slate-500">
                          ({t.fromClubName} → {t.toClubName})
                        </span>
                      </div>
                      <span className="font-bold text-sky-300 tabular-nums shrink-0 whitespace-nowrap">
                        OVR {t.ovr} · €{t.feeM}M
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {off.agingReport.worldNotableRetirements.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-slate-400">
                    은퇴한 베테랑
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {off.agingReport.worldNotableRetirements
                      .slice(0, 6)
                      .map((r) => (
                        <span
                          key={`wr-${r.playerId}`}
                          className="rounded border border-line px-1.5 py-0.5 text-[10.5px] text-slate-400 break-keep tabular-nums"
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
              className="btn-primary max-w-full gap-2 px-4 sm:px-5 py-2.5 text-[13px] sm:text-sm whitespace-nowrap"
            >
              2단계 · 정산과 재계약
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
            <section className="rounded-lg border border-line bg-panel p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                <h2 className="hud-title text-sm">
                  지난 시즌 정산
                </h2>
                <InfoHelpButton
                  title="2. 정산 · 재계약"
                  align="left"
                  guideTab="legacy"
                  guideSection="guide-legacy-dynasty"
                  items={[
                    '대회 상금, 홈 관중 수입, 시즌 중 스폰서·경영으로 번 돈을 여기서 한꺼번에 받습니다.',
                    off.finance.boardReview
                      ? '정산이 적자면 이월금에서 빠지고, 그래도 모자란 돈은 다음 시즌 수입에서 먼저 갚습니다.'
                      : '경영에서 난 적자는 정산금에서, 모자라면 이월금에서 빠집니다. €0M 아래로는 내려가지 않습니다.',
                    '여름마다 3~5명의 계약이 끝납니다. 성골 유스, 21세 이하, OVR 80 이하, 하나뿐인 GK는 빠집니다.',
                    '직접 각성시킨 선수는 유지비가 절반이고 재계약금도 30% 쌉니다.',
                  ]}
                />
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between gap-2 text-slate-300">
                  <span>리그 순위 상금 ({off.finance.leagueRank}위)</span>
                  <strong className="text-emerald-300">
                    {formatSignedEuroM(off.finance.leaguePrizeM)}
                  </strong>
                </div>
                <div className="flex justify-between gap-2 text-slate-300">
                  <span>자국 컵 상금</span>
                  <strong
                    className={
                      off.finance.cupPrizeM > 0
                        ? 'text-emerald-300'
                        : 'text-slate-500'
                    }
                  >
                    {formatSignedEuroM(off.finance.cupPrizeM)}
                  </strong>
                </div>
                <div className="flex justify-between gap-2 text-slate-300">
                  <span className="break-keep">
                    챔피언스리그 상금
                    {off.finance.uclPrizeM > 0 &&
                    typeof off.finance.uclLeaguePhaseBonusM === 'number' &&
                    typeof off.finance.uclKnockoutPrizeM === 'number' ? (
                      <span className="ml-1 text-[10.5px] text-slate-500">
                        (리그 페이즈 {off.finance.uclLeaguePhaseBonusM} + 토너먼트 {off.finance.uclKnockoutPrizeM})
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
                    {formatSignedEuroM(off.finance.uclPrizeM)}
                  </strong>
                </div>
                <div className="flex justify-between gap-2 text-[11.5px] font-bold text-emerald-200/90 pt-0.5">
                  <span>대회 상금 소계</span>
                  <span>{formatSignedEuroM(off.finance.totalPrizeM)}</span>
                </div>

                {/* v11.4.0 Matchday / Ticket Revenue Row */}
                {typeof off.finance.matchdayRevenueM === 'number' &&
                  off.finance.matchdayRevenueM > 0 && (
                    <div className="rounded-md bg-amber-500/8 px-2.5 py-2 space-y-1">
                      <div className="flex justify-between gap-2 text-amber-200 font-bold">
                        <span>홈 관중 수입</span>
                        <strong className="text-emerald-300">
                          {formatSignedEuroM(off.finance.matchdayRevenueM)}
                        </strong>
                      </div>
                      {off.finance.matchdayBreakdown && (
                        <div className="text-[10.5px] text-slate-400 leading-relaxed break-keep">
                          평균 관중률 {off.finance.matchdayBreakdown.avgAttendancePct}% · 홈 매진{' '}
                          {off.finance.matchdayBreakdown.selloutCount}회 · 홈경기 기본{' '}
                          {formatSignedEuroM(shownBaseGateM(off.finance.matchdayBreakdown))} · 빅매치{' '}
                          {formatSignedEuroM(off.finance.matchdayBreakdown.bigMatchBonusM)} · 공격 축구{' '}
                          {formatSignedEuroM(off.finance.matchdayBreakdown.attackEntertainmentBonusM)} · 스타 선수{' '}
                          {formatSignedEuroM(off.finance.matchdayBreakdown.starPowerBonusM)}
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
                              {formatSignedEuroM(off.finance.matchdayBreakdown.commercialTicketDeltaM)}
                            </span>
                          )}
                          {off.finance.matchdayBreakdown.squadIdentityPenaltyM < 0 &&
                            off.finance.matchdayBreakdown.squadIdentityPenaltyReason && (
                              <span className="block text-rose-300 font-semibold mt-0.5">
                                {off.finance.matchdayBreakdown.squadIdentityPenaltyReason}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  )}

                {off.finance.boardReview && (
                  <>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span>기본 스폰서</span>
                      <strong className="text-emerald-300">{formatSignedEuroM(off.finance.baseSponsorM ?? 0)}</strong>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="min-w-0 break-keep">
                        이사회 지원금{' '}
                        <span
                          className={`text-[11px] font-bold ${
                            off.finance.boardReview.met ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          목표 {off.finance.boardReview.targetRank}위 · {off.finance.boardReview.met ? '달성' : '미달'}
                        </span>
                      </span>
                      <strong
                        className={`shrink-0 ${
                          off.finance.boardReview.grantM > 0 ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        {formatSignedEuroM(off.finance.boardReview.grantM)}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span>구단 평판</span>
                      <strong className="text-slate-200">
                        {off.finance.boardReview.reputationBefore} → {off.finance.boardReview.reputationAfter}
                      </strong>
                    </div>
                  </>
                )}

                {/* v11.4.0 Deferred Commercial / Sponsor / Investment P&L Row */}
                {((off.finance.commercialDecisionLogs?.length ?? 0) > 0 ||
                  (off.finance.commercialRevenueM ?? 0) !== 0) && (
                  <div
                    className={`rounded-md border px-2.5 py-2 space-y-1 ${
                      (off.finance.commercialRevenueM ?? 0) >= 0
                        ? 'border-sky-500/25 bg-sky-500/8'
                        : 'border-rose-500/30 bg-rose-500/[0.06]'
                    }`}
                  >
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="min-w-0 text-slate-200 break-keep">
                        시즌 중 스폰서 · 경영 (
                        {off.finance.commercialDecisionLogs?.length ?? 0}건)
                      </span>
                      <strong
                        className={
                          (off.finance.commercialRevenueM ?? 0) > 0
                            ? 'shrink-0 text-emerald-300'
                            : (off.finance.commercialRevenueM ?? 0) < 0
                              ? 'shrink-0 text-rose-300'
                              : 'shrink-0 text-slate-400'
                        }
                      >
                        {formatSignedEuroM(off.finance.commercialRevenueM ?? 0)}
                      </strong>
                    </div>
                    {off.finance.commercialDecisionLogs &&
                      off.finance.commercialDecisionLogs.length > 0 && (
                        <div className="space-y-0.5 pt-0.5 border-t border-line">
                          {off.finance.commercialDecisionLogs.map((log) => (
                            <div
                              key={log.id}
                              className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400"
                            >
                              <span className="break-keep">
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
                                {formatSignedEuroM(log.deferredCashDeltaM)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                <div className="border-t border-line my-1.5" />
                <div className="flex justify-between gap-2 text-slate-300">
                  <span>선수단 유지비 (OVR이 높을수록 비쌈, 16~30%)</span>
                  <strong className="shrink-0 text-rose-300">
                    {formatSignedEuroM(-grossSquadUpkeepM(off.finance))}
                  </strong>
                </div>
                {off.finance.awakeningUpkeepDiscountM > 0 && (
                  <div className="flex justify-between gap-2 text-orange-200">
                    <span>직접 각성시킨 선수 절반 할인</span>
                    <strong className="shrink-0 text-emerald-300">
                      {formatSignedEuroM(off.finance.awakeningUpkeepDiscountM)}
                    </strong>
                  </div>
                )}
                {(off.finance.homegrownUpkeepSavedM ?? 0) > 0 && (
                  <div className="flex justify-between gap-2 text-emerald-200">
                    <span>성골 유스 할인 (OVR 84까지 무료, 85부터 절반)</span>
                    <strong className="shrink-0 text-emerald-300">
                      {formatSignedEuroM(off.finance.homegrownUpkeepSavedM ?? 0)}
                    </strong>
                  </div>
                )}
                {(off.finance.upkeepSupportM ?? 0) > 0 && (
                  <div className="flex justify-between gap-2 text-emerald-200">
                    <span>구단주 유지비 분담</span>
                    <strong className="shrink-0 text-emerald-300">{formatSignedEuroM(off.finance.upkeepSupportM ?? 0)}</strong>
                  </div>
                )}
                <div className="flex justify-between gap-2 text-[11.5px] font-bold text-rose-300 pt-0.5">
                  <span>최종 유지비</span>
                  <span>{formatSignedEuroM(-off.finance.finalSquadUpkeepM)}</span>
                </div>
                <div className="border-t border-line my-1.5" />
                <div className="flex flex-wrap justify-between gap-x-2 text-sm font-extrabold">
                  <span className="text-white">이번 여름 들어온 돈</span>
                  <span
                    className={
                      off.finance.wasDeficit
                        ? 'ml-auto text-amber-300'
                        : 'ml-auto text-emerald-400'
                    }
                  >
                    {formatSignedEuroM(off.finance.netOffseasonCashM)}
                    {off.finance.wasDeficit && !off.finance.boardReview
                      ? ' (적자는 €0M으로)'
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-400">
                  <span>지난 시즌 이월금</span>
                  <strong className="text-slate-200">
                    {formatSignedEuroM(off.finance.carryOverCashBeforeM)}
                  </strong>
                </div>
                {(off.finance.debtBeforeM ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-rose-300">
                    <span>지난 시즌에 밀린 적자</span>
                    <strong>{formatSignedEuroM(-(off.finance.debtBeforeM ?? 0))}</strong>
                  </div>
                )}
                {(off.finance.commercialDeficitDeductedFromCarryM ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-rose-300">
                    <span>이월금에서 뺀 경영 적자</span>
                    <strong>
                      {formatSignedEuroM(-(off.finance.commercialDeficitDeductedFromCarryM ?? 0))}
                    </strong>
                  </div>
                )}
                <div className="flex justify-between text-xs text-slate-400">
                  <span>정산 뒤 자금 (이월은 €320M까지)</span>
                  <strong className="text-slate-200">
                    {formatEuroM(off.finance.totalCashAfterM)}
                  </strong>
                </div>
                {(off.finance.debtCarriedM ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-rose-300">
                    <span>다음 시즌으로 넘어가는 적자</span>
                    <strong>{formatSignedEuroM(-(off.finance.debtCarriedM ?? 0))}</strong>
                  </div>
                )}
                {cashM !== off.finance.totalCashAfterM && (
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>재계약 · 매각으로 달라진 금액</span>
                    <strong
                      className={
                        cashM - off.finance.totalCashAfterM >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }
                    >
                      {formatSignedEuroM(cashM - off.finance.totalCashAfterM)}
                    </strong>
                  </div>
                )}
                <div className="flex justify-between gap-2 text-xs font-bold text-slate-200 pt-1.5 border-t border-line-strong">
                  <span>지금 쓸 수 있는 이적 자금</span>
                  <strong className="text-emerald-300">€{cashM}M</strong>
                </div>
              </div>
            </section>

            {/* Expiring Contracts (Renewal vs FA Release) & Big Club Bids */}
            <section className="rounded-lg border border-line bg-panel p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="hud-title hud-title--gold text-sm">
                  계약 만료 · 이적 제안
                </h2>
                <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
                  {pendingExpiringCount > 0 && (
                    <span className="hud-chip border-amber-400/50 bg-amber-500/15 text-amber-200">
                      미결정 {pendingExpiringCount}/{expiringList.length}명
                    </span>
                  )}
                  <span className="hud-chip border-emerald-500/40 bg-emerald-500/12 text-emerald-300">
                    자금 €{cashM}M
                  </span>
                </div>
              </div>

              {expiringList.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400 break-keep">
                    재계약하지 않은 선수는 5대 리그 다른 구단으로 떠나 다음 시즌에 상대로 만납니다.
                    {expiringList.some((item) => item.player.isLegend) &&
                      ' 클래식 선수는 다른 구단으로 가지 않고 그대로 떠납니다.'}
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
                        className={`rounded-lg border p-3 space-y-2 text-xs transition-colors duration-150 ${
                          item.decision === 'pending'
                            ? 'border-amber-400/35 bg-raised'
                            : item.decision === 'renewed' ? 'border-emerald-500/35 bg-emerald-500/8' : 'border-rose-500/35 bg-rose-500/8'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectedPlayer(item.player)}
                                className="tap-pad font-black text-white underline-offset-2 hover:text-amber-300 hover:underline cursor-pointer"
                              >
                                {item.player.name}
                              </button>
                              <span
                                className={`rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${badgeStyle}`}
                              >
                                {item.reasonBadge}
                              </span>
                              {item.loyaltyDiscountPct > 0 && (
                                <span className="rounded border border-emerald-400/50 bg-emerald-500/18 px-1.5 py-px text-[10px] font-bold text-emerald-300 whitespace-nowrap tabular-nums">
                                  충성도 -{item.loyaltyDiscountPct}%
                                </span>
                              )}
                              {item.surchargePct > 0 && (
                                <span className="rounded border border-rose-400/50 bg-rose-500/18 px-1.5 py-px text-[10px] font-bold text-rose-300 whitespace-nowrap tabular-nums">
                                  출전 불만 +{item.surchargePct}%
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-slate-400 break-keep tabular-nums">
                              {item.player.position} · OVR {item.player.ovr} · {age}세 · 시장가 €{item.baseMarketValueM}M
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">재계약금</div>
                            <div className="text-sm font-black text-amber-300">
                              €{item.renewalCostM}M
                            </div>
                          </div>
                        </div>

                        {item.decision === 'pending' ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line">
                            <PriceTalkPanel
                              talkId={`renewal-${item.player.id}`}
                              kind="renewal"
                              playerId={item.player.id}
                              basePriceM={item.renewalCostM}
                              reasonType={item.reasonType}
                            />
                            <span
                              className={`text-[10.5px] tabular-nums break-keep ${
                                canAfford ? 'text-slate-400' : 'text-rose-300'
                              }`}
                            >
                              {canAfford
                                ? `재계약하면 €${cashAfterRenew}M 남음`
                                : `€${item.renewalCostM - cashM}M 부족`}
                            </span>
                            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                data-sfx="coin"
                                disabled={!canAfford}
                                onClick={() =>
                                  offseasonDecideExpiringContract(
                                    item.player.id,
                                    'renewed',
                                  )
                                }
                                className="btn-ghost border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200 min-h-9 px-3 py-1.5 text-[11px] tabular-nums whitespace-nowrap"
                              >
                                재계약 확정 ({formatSignedEuroM(-item.renewalCostM)})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  offseasonDecideExpiringContract(
                                    item.player.id,
                                    'released',
                                  )
                                }
                                className="btn-ghost min-h-9 border-rose-500/40 px-3 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 whitespace-nowrap"
                              >
                                FA로 떠나보내기
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line text-[11px] font-extrabold">
                            {item.decision === 'renewed' ? (
                              <span className="text-emerald-300 tabular-nums break-keep">
                                재계약 완료 ({formatSignedEuroM(-item.renewalCostM)})
                              </span>
                            ) : (
                              <span className="text-rose-300 break-keep">
                                {item.signedByClubName
                                  ? `${josa(item.signedByClubName, '와/과')} 계약하고 팀을 떠났습니다`
                                  : 'FA로 떠났습니다. 빈자리 1명'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="empty-state py-4">
                  이번 여름에 계약이 끝나는 선수가 없습니다.
                </p>
              )}

              {visibleBigClubBids.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-line">
                  <div className="text-[11px] font-bold text-sky-300">
                    다른 구단이 부른 이적료
                  </div>
                  {visibleBigClubBids.map((bid) => {
                    const proceeds = computeSaleNetProceeds(bid.offerCashM);
                    return (
                    <div
                      key={bid.id}
                      className="rounded-md bg-sky-500/8 p-2.5 space-y-2 text-xs"
                    >
                      <p className="text-slate-200 break-keep">{summerBidPitch(bid)}</p>
                      <div className="rounded border border-white/[0.06] bg-canvas/70 px-2 py-1 text-[10.5px] text-slate-300 tabular-nums break-keep">
                        이적료 <strong className="text-white">€{proceeds.grossFeeM}M</strong> · 수수료(-15%){' '}
                        <strong className="text-rose-300">{formatSignedEuroM(-proceeds.commissionFeeM)}</strong> →{' '}
                        <span className="whitespace-nowrap">
                          실수령 <strong className="text-emerald-300">€{proceeds.netProceedsM}M</strong>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400 tabular-nums break-keep">
                          {bid.player.name} (OVR {bid.player.ovr}) · 시장가 €
                          {bid.marketValueM}M
                          {bidVsMarketLabel(bid) && `보다 ${bidVsMarketLabel(bid)}`}
                          {bid.contractExpiringDiscountPct ? (
                            <span className="text-amber-300/90"> · 계약 만료 -{bid.contractExpiringDiscountPct}%</span>
                          ) : bid.contractExpirySplash ? (
                            <span className="text-emerald-300/90"> · 계약 만료에도 거액</span>
                          ) : null}
                        </span>
                        {bid.status === 'pending' ? (
                          <div className="ml-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              data-sfx="coin"
                              onClick={() =>
                                offseasonDecideBigClubBid(bid.id, 'accepted')
                              }
                              className="btn-ghost border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200 min-h-9 px-2.5 py-1 text-[11px] tabular-nums whitespace-nowrap"
                            >
                              매각 ({formatSignedEuroM(proceeds.netProceedsM)})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                offseasonDecideBigClubBid(bid.id, 'rejected')
                              }
                              className="btn-ghost min-h-9 px-2.5 py-1 text-[11px] whitespace-nowrap"
                            >
                              거절
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`ml-auto text-[11px] font-extrabold tabular-nums whitespace-nowrap ${
                              bid.status === 'accepted' ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          >
                            {bid.status === 'accepted'
                              ? `매각 완료 (${formatSignedEuroM(proceeds.netProceedsM)})`
                              : season?.clubBusiness?.talks[bid.id]?.closed === 'walked'
                                ? '협상 결렬'
                                : '제안 거절'}
                          </span>
                        )}
                      </div>
                      {bid.status === 'pending' && (
                        <PriceTalkPanel
                          talkId={bid.id}
                          kind="sale"
                          playerId={bid.player.id}
                          basePriceM={bid.offerCashM}
                        />
                      )}
                    </div>
                    );
                  })}
                </div>
              ) : (
                <p className="empty-state py-4">
                  다른 구단이 보낸 제안이 없습니다.
                </p>
              )}

              {/* Proactive User Player Sale Listing Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-line">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-white">
                    <span className="break-keep">선수 내놓기</span>
                    {(off.listedSoldPlayerIds?.length ?? 0) > 0 && (
                      <span className="hud-chip border-emerald-500/35 bg-emerald-500/12 text-emerald-300">
                        {off.listedSoldPlayerIds!.length}명 매각
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 break-keep">
                    내놓으면 관심 있는 구단이 값을 부릅니다. 찾는 구단이 없을 수도 있습니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSaleModalOpen(true)}
                  className="btn-ghost border-amber-400/45 min-h-9 px-3.5 py-2 text-xs text-amber-200 hover:bg-amber-500/10 hover:text-amber-100 whitespace-nowrap shrink-0"
                >
                  <Tag className="w-3.5 h-3.5" />
                  선수 판매
                </button>
              </div>
            </section>
          </div>

          {/* Season Staff Coach Replacement */}
          <section className="rounded-lg border border-line bg-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="hud-title text-sm">
                시즌 {off.targetSeasonNumber} 수석코치
              </h2>
              <button
                type="button"
                onClick={() => offseasonSelectStaffCoach(null)}
                className="inline-flex min-h-9 items-center text-[11px] font-bold text-slate-400 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                코치 없이 가기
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
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer ${
                      picked
                        ? 'border-emerald-500 bg-emerald-500/[0.07]'
                        : 'border-line bg-canvas hover:bg-hover'
                    }`}
                  >
                    <div className="rounded-md border border-line-strong bg-panel p-1 shrink-0">
                      <PixelManagerAvatar
                        avatar={coach.avatar}
                        clubPrimaryColor={coach.clubPrimaryColor}
                        clubSecondaryColor={coach.clubSecondaryColor}
                        size={36}
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-white">
                          {coach.name}
                        </span>
                        <span className="hud-chip">
                          {coach.categoryLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-emerald-300 break-keep">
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => offseasonSetStep(1)}
              className="btn-ghost min-h-9 px-4 py-2 text-xs whitespace-nowrap"
            >
              ← 1단계
            </button>
            <button
              type="button"
              disabled={!canLeaveStep2}
              onClick={() => offseasonSetStep(3)}
              className="btn-primary ml-auto max-w-full gap-2 px-4 sm:px-5 py-2.5 text-[13px] sm:text-sm whitespace-nowrap"
            >
              {!canLeaveStep2
                ? pendingExpiringCount > 0
                  ? `계약 만료 ${pendingExpiringCount}명부터 정하세요`
                  : '수석코치를 정하세요'
                : '3단계 · 유스 아카데미'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 3: YOUTH ACADEMY CALL-UP + LIVE PITCHBOARD ═══════════════ */}
      {off.step === 3 && (
        <div className="space-y-4">
          <section className="rounded-lg border border-line bg-panel p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="hud-title text-sm">
                    유스 아카데미 · 새 유망주
                  </h2>
                  <InfoHelpButton
                    title="3. 유스 아카데미"
                    align="left"
                    guideTab="legacy"
                    guideSection="guide-legacy-dynasty"
                    items={[
                      '아카데미에 남은 선수는 여름마다 OVR이 1~2 오르고, 드물게 4~6까지 오릅니다.',
                      '빈자리는 17~19세 새 유망주로 채워 늘 3명을 둡니다.',
                      '지금 1명을 무료로 올려도 되고, 시즌 중에 스쿼드의 아카데미에서 올려도 됩니다.',
                      '성골 유스는 적응 기간이 없고 훈련이 30% 빠릅니다. 유지비와 재계약금은 OVR 84까지 무료, 85부터 절반입니다.',
                      '16명이 다 찼으면 내보낼 선수 1명을 골라야 합니다. 내보낸 선수는 바로 FA 시장으로 갑니다.',
                    ]}
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1 break-keep">
                  {totalCount >= 16 && !off.youthDecisionDone
                    ? '후보를 고르고 내보낼 선수를 누르면, 바뀐 팀이 피치에 나옵니다.'
                    : '후보를 누르면 그 선수를 넣은 팀이 피치에 나옵니다.'}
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
                  className="btn-ghost min-h-9 px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  올리지 않고 넘어가기
                </button>
              )}
            </div>

            {/* Phase 2: Academy Offseason Residual Growth & New Recruits Settlement Summary */}
            {(() => {
              const finishedSeasonNumber = Math.max(
                1,
                off.targetSeasonNumber - 1,
              );
              const offseasonAcademyEvents = filterOffseasonAcademyEvents(
                off.academyOffseasonEvents,
                finishedSeasonNumber,
              );
              if (
                offseasonAcademyEvents.length === 0 &&
                (off.academyNewRecruits?.length ?? 0) === 0
              ) {
                return null;
              }
              return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 rounded-lg border border-line bg-canvas p-3 text-xs break-keep">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-emerald-300">
                    아카데미 선수 성장 (시즌 {finishedSeasonNumber})
                  </div>
                  {offseasonAcademyEvents.length > 0 ? (
                    <div className="space-y-1">
                      {offseasonAcademyEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px] tabular-nums ${
                            ev.isBreakthrough
                              ? 'border-amber-400/45 bg-amber-500/10 text-amber-100'
                              : 'border-line bg-panel text-slate-200'
                          }`}
                        >
                          <span className="break-keep font-bold">
                            {ev.playerName} ({ev.position})
                            {ev.isBreakthrough ? <span className="whitespace-nowrap text-amber-300"> · 급성장</span> : null}
                          </span>
                          <span
                            className={`shrink-0 font-mono font-black ${
                              ev.isBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {ev.oldOvr} → {ev.newOvr} (+{ev.ovrDelta})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      남은 선수가 없어 새 유망주 {off.academyNewRecruits?.length ?? 0}명을 받았습니다.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-sky-300">
                    새로 들어온 유망주
                  </div>
                  {(off.academyNewRecruits?.length ?? 0) > 0 ? (
                    <div className="space-y-1">
                      {off.academyNewRecruits!.map((rec) => {
                        const scout = getYouthScoutReport(rec);
                        return (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-2 rounded border border-line bg-panel px-2 py-1 text-[11px] tabular-nums"
                          >
                            <span className="break-keep font-bold text-white">
                              {rec.name}{' '}
                              <span className="whitespace-nowrap font-semibold text-slate-400">
                                {rec.mainPositions[0] ?? rec.position} · {rec.age}세
                              </span>
                            </span>
                            <span className="shrink-0 font-mono font-bold text-emerald-300 whitespace-nowrap">
                              OVR {rec.ovr} · <span className="text-amber-300">{scout.starsText}</span> {scout.rangeShortLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      아카데미가 3명으로 차 있어 새로 들어온 선수는 없습니다.
                    </p>
                  )}
                </div>
              </div>
              );
            })()}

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
                            ? `${state.userClub.name} · ${selectedYouthCand.player.name} 미리보기`
                            : `${state.userClub.name} (${totalCount}/16명)`
                        }
                        headerRight={
                          <span className="font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                            A <strong className="text-white">{formatDecimal1(activeRatings.effectiveAtt)}</strong> · M{' '}
                            <strong className="text-white">{formatDecimal1(activeRatings.effectiveMid)}</strong> · D{' '}
                            <strong className="text-white">{formatDecimal1(activeRatings.effectiveDef)}</strong>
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
                            <span className="inline-flex items-center gap-0.5 font-bold text-slate-400">
                              {player.isYouthAcademy ? '🌱' : ''}
                              {age !== null ? `${age}세` : player.classicEra ?? 'FA'}
                              {isSoleGk ? ' 🔒' : ''}
                            </span>
                          );
                        }}
                      />
                      {youthPreview?.isActive && selectedYouthCand && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] tabular-nums">
                          <span className="font-bold text-emerald-200 break-keep">
                            {selectedYouthCand.player.name} ({selectedYouthCand.player.position} · OVR {selectedYouthCand.player.ovr}) 투입 미리보기
                          </span>
                          <div className="ml-auto flex items-center gap-2 font-mono font-extrabold whitespace-nowrap">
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
                              OVR {formatSignedDelta1(youthPreview.ovrDelta, '0.0')}
                            </span>
                          </div>
                        </div>
                      )}
                      {soleGkNotice && (
                        <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.06] px-3 py-1.5 text-[11px] font-bold text-rose-200 break-keep">
                          {soleGkNotice}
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
                            : 'border-line bg-canvas';

                  return (
                    <div
                      key={cand.player.id}
                      onClick={() => {
                        if (off.youthDecisionDone) return;
                        setSelectedYouthId(cand.player.id);
                        setSoleGkNotice(null);
                      }}
                      className={`rounded-lg border p-3 space-y-2 transition-colors duration-150 cursor-pointer ${tierColor} ${
                        isSelected ? 'ring-2 ring-emerald-500' : 'hover:bg-hover'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div
                            className={`text-[10px] font-bold whitespace-nowrap ${
                              cand.tier === 'generational' ? 'text-amber-300' : 'text-slate-400'
                            }`}
                          >
                            {cand.tierLabel}
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-extrabold text-white break-keep leading-snug">
                              {cand.player.name}
                            </span>
                            <button
                              type="button"
                              aria-label={`${cand.player.name} 상세 보기`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedPlayer(cand.player);
                              }}
                              className="-my-1 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-hover hover:text-sky-300 transition-colors duration-150 cursor-pointer shrink-0"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {cand.player.mainPositions.join('/')} · {cand.player.age}세
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="font-display text-2xl font-black text-white leading-none">
                            {cand.player.ovr}
                          </div>
                          <div className="mt-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                            {getYouthScoutReport(cand.player).starsText}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                            {getYouthScoutReport(cand.player).badgeText}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {cand.fitsManager && (
                          <span className="hud-chip border-emerald-400/40 bg-emerald-500/20 text-emerald-200">
                            감독 궁합
                          </span>
                        )}
                        {cand.fillsTeamNeed && (
                          <span className="hud-chip border-sky-400/40 bg-sky-500/20 text-sky-200">
                            약한 자리
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-400 leading-relaxed break-keep">
                        {cand.scoutHeadline}
                      </p>

                      {off.youthDecisionDone ? (
                        <div
                          className={`text-xs font-extrabold ${
                            isSigned ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          {isSigned ? '1군 승격' : '아카데미 잔류'}
                        </div>
                      ) : totalCount < 16 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            offseasonDecideYouth(cand.player.id);
                          }}
                          className="btn-ghost border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200 w-full min-h-9 py-2 text-xs"
                        >
                          빈자리에 올리기 (무료)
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
                          className={`w-full min-h-9 rounded-lg border px-2 py-2 text-xs font-extrabold break-keep cursor-pointer transition-colors duration-150 ${
                            isSelected
                              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-200'
                              : 'border-emerald-500/45 bg-transparent text-emerald-200 hover:bg-emerald-500/10'
                          }`}
                        >
                          {isSelected
                            ? '선택됨 · 내보낼 선수를 고르세요'
                            : '올리기 (1명 방출 필요)'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Release Selector when Squad is Full (16/16) — synced with direct PitchBoard clicks */}
            {!off.youthDecisionDone && totalCount >= 16 && selectedYouthCand && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/8 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 text-xs font-extrabold text-amber-200 break-keep">
                    16명이 다 찼습니다. 피치나 아래 목록에서 내보낼 선수 1명을 고르세요.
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
                    className="btn-ghost border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200 ml-auto min-h-9 max-w-full px-3.5 py-1.5 text-xs whitespace-nowrap"
                  >
                    {selectedReleaseId
                      ? `${validSquad.find((p) => p.id === selectedReleaseId)?.name ?? ''} 방출하고 올리기`
                      : '내보낼 선수를 고르세요'}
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
                        className={`flex min-h-8 min-w-0 items-center justify-between gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'border-rose-500/60 bg-rose-500/10 text-white'
                            : 'border-line bg-panel text-slate-300 hover:bg-hover'
                        }`}
                      >
                        <span className="min-w-0 break-keep font-bold">{p.name}</span>
                        <span className="tabular-nums text-[10.5px] text-slate-400 shrink-0 whitespace-nowrap">
                          {p.position} {p.ovr} · {p.isLegend ? 'FA' : `${getPlayerAge(p)}세`}
                          {isSoleGkLocked ? ' · 하나뿐인 GK' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => offseasonSetStep(2)}
              className="btn-ghost min-h-9 px-4 py-2 text-xs"
            >
              ← 2단계
            </button>
            <button
              type="button"
              disabled={!off.youthDecisionDone}
              onClick={() => offseasonSetStep(4)}
              className="btn-primary ml-auto max-w-full gap-2 px-4 sm:px-5 py-2.5 text-[13px] sm:text-sm whitespace-nowrap"
            >
              {!off.youthDecisionDone
                ? '유스를 올리거나 넘어가세요'
                : '4단계 · 여름 이적시장'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 4: UNIFIED TRANSFER MARKET + NEW SEASON KICKOFF ═══════════════ */}
      {off.step === 4 && (
        <div className="space-y-3 pt-0.5 scroll-mt-14">
          <TransferMarketModal embedded mode="offseason" />

          {/* Kickoff Footer with Strict 16-Man + 1 GK Validation */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-amber-500/30 bg-panel px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs break-keep">
              {integrity.valid ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-300">
                  <Check className="w-4 h-4 shrink-0" />
                  16명과 GK {gkCount}명 준비 끝 · 시즌 {off.targetSeasonNumber} 개막 가능
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-300">
                  <TrendingDown className="w-4 h-4 shrink-0" />
                  {integrity.reason}
                </span>
              )}
            </div>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => offseasonSetStep(3)}
                className="btn-ghost min-h-9 px-3.5 py-2 text-xs"
              >
                ← 3단계
              </button>
              <button
                id="start-next-dynasty-season-btn"
                type="button"
                data-sfx="confirm"
                disabled={!integrity.valid || Boolean(off.pendingHijack)}
                onClick={startNextDynastySeason}
                className="btn-primary px-5 py-2.5 text-sm whitespace-nowrap"
              >
                시즌 {off.targetSeasonNumber} 개막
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
        currentSeasonNumber={off.targetSeasonNumber}
        combinedStats={season.allPlayerStats}
        userLeagueId={season.leagueId}
        userLeagueClubs={season.clubs}
        otherLeagues={season.otherLeagues ?? {}}
        listedAttemptedPlayerIds={off.listedAttemptedPlayerIds ?? []}
        listedSoldPlayerIds={off.listedSoldPlayerIds ?? []}
        expiringPlayerIds={(off.expiringContracts ?? [])
          .filter((c) => c.decision === 'pending')
          .map((c) => c.player.id)}
        onMarkListed={offseasonMarkPlayerListed}
        onConfirmSale={offseasonSellListedPlayer}
      />
    </div>
  );
}
