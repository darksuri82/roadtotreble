import {
  AlertTriangle,
  ArrowRight,
  Check,
  Coins,
  Crown,
  Dices,
  Flame,
  Lock,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  countSquadGoalkeepers,
  countSquadPlayers,
  validateSquad16Integrity,
} from '../../engine/offseasonEngine';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { evaluateOffseasonCashSigning } from '../../engine/transferEngine';
import { useGame } from '../../store/GameContext';
import type { OffseasonStep } from '../../types/dynasty';
import type { Player } from '../../types/player';
import { getUserRank } from '../../engine/standingsEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';

const STEP_LABELS: { step: OffseasonStep; title: string; short: string }[] = [
  { step: 1, title: '에이징·성장·AI 리빌딩', short: '1. 에이징' },
  { step: 2, title: '재정·재계약·오퍼·코치', short: '2. 재정/코치' },
  { step: 3, title: '유스 아카데미 콜업', short: '3. 유스' },
  { step: 4, title: '여름 이적시장·개막', short: '4. 여름/개막' },
];

export function OffseasonWizard() {
  const {
    state,
    offseasonSetStep,
    offseasonDecideClassic,
    offseasonDecideBigClubBid,
    offseasonSelectStaffCoach,
    offseasonDecideYouth,
    offseasonSpinSummerClubs,
    offseasonAttemptCashSigning,
    offseasonAttemptSummerTrade,
    offseasonResolveHijack,
    offseasonEmergencyFill,
    startNextDynastySeason,
  } = useGame();

  const [selectedYouthId, setSelectedYouthId] = useState<string | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [activeClubReel, setActiveClubReel] = useState<number>(0);
  const [tradeUserOutId, setTradeUserOutId] = useState<string | null>(null);
  const [tradeCashM, setTradeCashM] = useState<number>(0);

  const season = state.season;
  const dynasty = state.dynasty;
  const off = dynasty?.offseason;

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

  if (!season || !dynasty || !off) return null;

  const cashM = season.budgetState?.transferCashM ?? 0;
  const totalCount = countSquadPlayers(state.starters, state.bench);
  const gkCount = countSquadGoalkeepers(state.starters, state.bench);
  const integrity = validateSquad16Integrity(state.starters, state.bench);
  const ovrDelta =
    Math.round((currentStarterAvgOvr - off.prevTeamAvgOvr) * 10) / 10;

  const pendingClassicCount = off.classicContracts.filter(
    (c) => c.decision === 'pending',
  ).length;
  const canLeaveStep2 = pendingClassicCount === 0 && off.staffCoachDecisionDone;
  const userRank = getUserRank(season.standings, USER_CLUB_ID);

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-4 py-3 sm:py-5 space-y-4">
      {/* Top Dynasty Offseason HUD + Fixed 4-Step Progress Bar */}
      <section className="rounded-2xl border border-slate-800 bg-[#111822] p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
                <Crown className="w-3.5 h-3.5" />
                왕조 오프시즌 · 시즌 {off.targetSeasonNumber}/3 준비
              </span>
              <span className="text-xs font-bold text-slate-400 break-keep">
                {state.userClub.name}
              </span>
              <InfoHelpButton
                title="오프시즌 4단계 가이드"
                label="도움말"
                align="left"
                guideTab="legacy"
                items={[
                  '오프시즌은 무조건 강해지는 구간이 아닙니다! 노화·은퇴·유지비·협상 실패를 잘 관리해야 전력을 지키거나 끌어올릴 수 있습니다.',
                  'Step 1(에이징·AI 리빌딩) → Step 2(재정·클래식·빅클럽 오퍼·수석 코치 교체) → Step 3(성골 유스) → Step 4(여름 이적·개막) 순으로 진행합니다.',
                  '개막 전 16명 & GK 최소 1명 규격을 채워야 하며, 자금이 부족하면 Step 4에서 무료 OVR 73~75 긴급 백업으로 언제든 충원할 수 있습니다.',
                  '새 시즌 개막 시 부상·사기·FFP·훈련장 2슬롯 감쇠는 초기화되고, 각성 완료 선수의 평생 1회 기록은 유지됩니다.',
                ]}
              />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white break-keep">
              {STEP_LABELS.find((s) => s.step === off.step)?.title}
            </h1>
          </div>

          {/* Live Squad Strength & Cash HUD */}
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <div className="rounded-xl border border-slate-800 bg-[#0b1018] px-3 py-1.5">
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
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : isDone
                      ? 'border-slate-700 bg-slate-800/70 text-slate-300'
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

      {/* ═══════════════ STEP 1: AGING · GROWTH · RETIREMENT & AI REBUILDING ═══════════════ */}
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
                      '타 5대 리그 96개 AI 구단도 유망주 폭풍 성장·AI 포텐 각성·AI↔AI 실전 이적으로 세대교체를 진행합니다.',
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

              <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                {[...off.agingReport.userChanges]
                  .filter((c) => !c.retired)
                  .sort((a, b) => Math.abs(b.ovrDelta) - Math.abs(a.ovrDelta) || b.ovrDelta - a.ovrDelta)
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

            {/* AI World Breakouts, Big Transfers & Retirements */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3.5">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-400" />
                유럽 5대 리그 세대교체 · AI 리빌딩 브리핑
              </h2>

              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-emerald-300">
                  🌟 타팀 유망주 폭풍 성장 & AI 자체 브레이크아웃
                </div>
                {off.agingReport.worldYouthBreakouts.length === 0 ? (
                  <p className="text-xs text-slate-500">주요 급성장 기록 없음</p>
                ) : (
                  <div className="space-y-1 max-h-[145px] overflow-y-auto pr-1">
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
                              AI 각성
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
                  🔄 AI 구단 오프시즌 주요 영입
                </div>
                <div className="space-y-1 max-h-[135px] overflow-y-auto pr-1">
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
                    {off.agingReport.worldNotableRetirements.slice(0, 6).map((r) => (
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
              Step 2 · 재정 정산 & 수석 코치 교체로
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
                  직전 시즌 재정 정산 (€850M 경제 기준)
                </h2>
                <InfoHelpButton
                  title="Step 2 · 유지비 · 클래식 재계약 · 수석 코치"
                  align="left"
                  guideTab="legacy"
                  items={[
                    '직전 시즌 상금에서 16인 스쿼드 유지비를 차감해 오프시즌 순유입 현금이 정산됩니다(적자 시 파산 없이 유입 €0M).',
                    '훈련장/실전 각성으로 직접 키운 OVR 상승분은 유지비가 50% 감면되어 육성 구단이 유리합니다.',
                    '시대별 클래식은 노화 대신 1시즌 계약이 만료되므로 현금 재계약 또는 FA 복귀를 선택하세요.',
                    '직전 시즌 수석 코치 계약이 종료되며, 새 시즌을 함께할 수석 코치를 3명 중 1명 새로 선임해야 다음 단계로 이동합니다.',
                  ]}
                />
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-300">
                  <span>리그 순위 상금 ({off.finance.leagueRank}위)</span>
                  <strong className="text-emerald-300">+€{off.finance.leaguePrizeM}M</strong>
                </div>
                {off.finance.cupPrizeM > 0 && (
                  <div className="flex justify-between text-slate-300">
                    <span>자국 컵 상금</span>
                    <strong className="text-emerald-300">+€{off.finance.cupPrizeM}M</strong>
                  </div>
                )}
                {off.finance.uclPrizeM > 0 && (
                  <div className="flex justify-between text-slate-300">
                    <span>UEFA 챔피언스리그 상금</span>
                    <strong className="text-emerald-300">+€{off.finance.uclPrizeM}M</strong>
                  </div>
                )}
                <div className="border-t border-slate-800 my-1.5" />
                <div className="flex justify-between text-slate-300">
                  <span>16인 스쿼드 기본 유지비</span>
                  <strong className="text-rose-300">-€{off.finance.rawSquadUpkeepM}M</strong>
                </div>
                {off.finance.awakeningUpkeepDiscountM > 0 && (
                  <div className="flex justify-between text-violet-200">
                    <span>🔥 직접 각성 육성 유지비 50% 감면</span>
                    <strong className="text-emerald-300">
                      +€{off.finance.awakeningUpkeepDiscountM}M 절감
                    </strong>
                  </div>
                )}
                <div className="border-t border-slate-800 my-1.5" />
                <div className="flex justify-between text-sm font-extrabold">
                  <span className="text-white">오프시즌 순유입 현금</span>
                  <span
                    className={
                      off.finance.wasDeficit ? 'text-amber-300' : 'text-emerald-400'
                    }
                  >
                    +€{off.finance.netOffseasonCashM}M
                    {off.finance.wasDeficit ? ' (유지비 초과 · 적자 0M 처리)' : ''}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-400">
                  <span>현재 가용 여름 이적 자금</span>
                  <strong className="text-emerald-300">€{cashM}M</strong>
                </div>
              </div>
            </section>

            {/* Classic Renewals & Big Club Bids */}
            <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" />
                클래식 재계약 & AI 빅클럽 영입 오퍼
              </h2>

              {off.classicContracts.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-amber-300">
                    시대별 클래식 1시즌 특별 계약 만료 (필수 결정)
                  </div>
                  {off.classicContracts.map((cc) => (
                    <div
                      key={cc.player.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5 text-xs"
                    >
                      <div>
                        <strong className="text-amber-200">{cc.player.name}</strong>{' '}
                        <span className="text-slate-300">
                          ({cc.player.classicEra} · OVR {cc.player.ovr})
                        </span>
                      </div>
                      {cc.decision === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={cashM < cc.renewalCostM}
                            onClick={() =>
                              offseasonDecideClassic(cc.player.id, 'renewed')
                            }
                            className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            재계약 (-€{cc.renewalCostM}M)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              offseasonDecideClassic(cc.player.id, 'released')
                            }
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                          >
                            계약 만료 (FA)
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-extrabold text-emerald-300">
                          {cc.decision === 'renewed' ? '✓ 재계약 완료' : 'FA 복귀 완료'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {off.bigClubBids.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-sky-300">
                    AI 빅클럽 에이스 현금 매각 오퍼 (수락 시 실제 해당 AI 구단 이적)
                  </div>
                  {off.bigClubBids.map((bid) => (
                    <div
                      key={bid.id}
                      className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-2.5 space-y-2 text-xs"
                    >
                      <p className="text-slate-200 break-keep">{bid.pitch}</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {bid.player.name} (OVR {bid.player.ovr}) · 시장가 €{bid.marketValueM}M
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

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => offseasonSetStep(1)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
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
                ? '클래식 재계약·수석 코치를 먼저 선택하세요'
                : 'Step 3 · 유스 아카데미 콜업으로'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ STEP 3: YOUTH ACADEMY CALL-UP (OVR 66..82 SPECTRUM) ═══════════════ */}
      {off.step === 3 && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h2 className="text-sm font-extrabold text-white">
                    유스 아카데미 성골 원석 콜업 (무료 · 1명 승격 또는 건너뛰기)
                  </h2>
                  <InfoHelpButton
                    title="Step 3 · 광폭 성골 유스 (OVR 66~82)"
                    align="left"
                    guideTab="legacy"
                    items={[
                      '17~18세 성골 유스 원석 3명 중 1명을 무료로 승격하거나 건너뛸 수 있습니다.',
                      'OVR 66~69 미완성 원석부터 드문 확률의 80~82 세대급 초신성까지 폭넓게 등장하며, 훈련장 집중 육성과 오프시즌 성장 잠재력이 높습니다.',
                      '16명 만석 상태라면 기존 선수 1명 방출이 필요하며, 팀의 유일한 골키퍼(GK)는 방출할 수 없습니다.',
                    ]}
                  />
                </div>
                <p className="text-xs text-slate-400 mt-0.5 break-keep">
                  60대 미완성 원석부터 희귀 80초반 세대급 초신성까지 폭넓게 등장합니다.
                </p>
              </div>
              {!off.youthDecisionDone && (
                <button
                  type="button"
                  onClick={() => offseasonDecideYouth(null)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  이번 시즌 콜업 건너뛰기
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${tierColor} ${
                      isSelected ? 'ring-2 ring-emerald-400' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10.5px] font-extrabold text-amber-300">
                          {cand.tierLabel}
                        </div>
                        <div className="text-sm font-extrabold text-white">
                          {cand.player.name}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {cand.player.mainPositions.join('/')} · {cand.player.age}세
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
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
                        onClick={() => offseasonDecideYouth(cand.player.id)}
                        className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        빈자리로 즉시 승격 (무료)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedYouthId(cand.player.id);
                          setSelectedReleaseId(null);
                        }}
                        className="w-full rounded-xl border border-emerald-400/50 bg-emerald-500/15 py-2 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        승격 선택 (1명 방출 필요)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Release Selector when Squad is Full (16/16) */}
            {!off.youthDecisionDone && totalCount >= 16 && selectedYouthId && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-200">
                    16명 만석 · 방출할 기존 선수 1명을 선택하세요 (유일 GK 방출 불가)
                  </span>
                  <button
                    type="button"
                    disabled={!selectedReleaseId}
                    onClick={() => {
                      if (selectedYouthId && selectedReleaseId) {
                        offseasonDecideYouth(selectedYouthId, selectedReleaseId);
                        setSelectedYouthId(null);
                        setSelectedReleaseId(null);
                      }
                    }}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    방출 후 유스 승격 확정
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {validSquad.map((p) => {
                    const chosenCand = off.youthCandidates.find(
                      (c) => c.player.id === selectedYouthId,
                    );
                    const isSoleGkLocked =
                      p.position === 'GK' &&
                      gkCount <= 1 &&
                      chosenCand?.player.position !== 'GK';
                    const active = selectedReleaseId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={isSoleGkLocked}
                        onClick={() => setSelectedReleaseId(p.id)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'border-rose-400 bg-rose-500/20 text-white'
                            : 'border-slate-700 bg-[#0b1018] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span className="truncate font-bold">{p.name}</span>
                        <span className="tabular-nums text-[11px] shrink-0">
                          {p.position} {p.ovr}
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

      {/* ═══════════════ STEP 4: SUMMER TRANSFER MARKET & NEW SEASON KICKOFF ═══════════════ */}
      {off.step === 4 && (
        <div className="space-y-4">
          {/* AI Hijacking Intercept Banner */}
          {off.pendingHijack && (
            <section className="rounded-2xl border-2 border-rose-500/70 bg-rose-950/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-rose-200 break-keep">
                    {off.pendingHijack.headline}
                  </h3>
                  <p className="text-xs text-slate-200 break-keep">
                    {off.pendingHijack.detail}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    cashM <
                    off.pendingHijack.originalCashOfferM +
                      off.pendingHijack.matchCashRequiredM
                  }
                  onClick={() => offseasonResolveHijack(true)}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  🔥 +€{off.pendingHijack.matchCashRequiredM}M 추가 현금 맞불 (총 €
                  {off.pendingHijack.originalCashOfferM +
                    off.pendingHijack.matchCashRequiredM}
                  M)
                </button>
                <button
                  type="button"
                  onClick={() => offseasonResolveHijack(false)}
                  className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
                >
                  영입 철회 ({off.pendingHijack.hijackingClub.name} 영입 허용)
                </button>
              </div>
            </section>
          )}

          {/* Market Controls Header */}
          <section className="rounded-2xl border border-slate-800 bg-[#0e141d] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h2 className="text-sm font-extrabold text-white">
                    여름 프리시즌 이적시장 ·{' '}
                    {totalCount < 16
                      ? `빈자리 ${16 - totalCount}명 (현금 단독 영입 모드)`
                      : '16/16 정원 충족 (1:1 트레이드 모드)'}
                  </h2>
                  <InfoHelpButton
                    title="Step 4 · 여름 이적 · 적응기 1경기 · 긴급 백업"
                    align="left"
                    guideTab="transfer"
                    items={[
                      '빈자리(16명 미만)가 있으면 우리 선수 방출 없이 현금 단독 영입이 가능하며, 16명이 채워지면 1:1 트레이드 모드로 자동 전환됩니다.',
                      '여름 프리시즌 영입생의 적응기는 시즌 중(3경기)보다 완화된 1경기만 적용됩니다.',
                      'OVR 84+·급매 타깃 협상 시 라이벌 빅클럽의 🚨 하이재킹이 발생할 수 있으며, 🔒 NFS·은퇴 예정 노장은 영입 불가입니다.',
                      '자금이 부족하거나 협상에 실패해 16명을 채우지 못한 경우, 우측 [무료 구단 백업/FA 긴급 충원 (OVR 73~75)]으로 언제든 개막 가능합니다.',
                    ]}
                  />
                </div>
                <p className="text-[11px] text-slate-400 break-keep">
                  남은 협상 기회 {off.summerAttemptsRemaining}/{off.summerMaxAttempts}회 · 프리시즌 영입생 적응기 1경기 · NFS 핵심 에이스 &amp; 은퇴 예정 잠금 적용
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!off.summerHasSpun && (
                  <button
                    type="button"
                    onClick={offseasonSpinSummerClubs}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                  >
                    <Dices className="w-4 h-4" />
                    여름 협상 구단 3곳 룰렛 돌리기
                  </button>
                )}
                {!integrity.valid && (
                  <button
                    type="button"
                    onClick={offseasonEmergencyFill}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    무료 구단 백업/FA 긴급 충원 (OVR 73~75)
                  </button>
                )}
              </div>
            </div>

            {off.summerLastMessage && (
              <div className="rounded-xl border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs font-bold text-slate-200 break-keep">
                {off.summerLastMessage}
              </div>
            )}

            {/* Rolled Clubs & Targets */}
            {off.summerHasSpun && off.summerRolledClubs.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {off.summerRolledClubs.map((offer, idx) => (
                    <button
                      key={`reel-${offer.reelIndex}`}
                      type="button"
                      onClick={() => setActiveClubReel(idx)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                        activeClubReel === idx
                          ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-800 bg-[#0b1018] text-slate-400 hover:text-white'
                      }`}
                    >
                      {offer.isLegendSlot
                        ? `✨ ${offer.classicEra ?? '클래식'} FA`
                        : `${offer.club?.name ?? '구단'} (${offer.clubRank}위)`}
                    </button>
                  ))}
                </div>

                {/* When squad is 16/16, pick 1 outgoing player for 1:1 trade */}
                {totalCount >= 16 && (
                  <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-300">
                        1:1 트레이드 · 보낼 우리 선수 1명 선택 + 추가 현금 (€{tradeCashM}M)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={cashM}
                        step={5}
                        value={Math.min(tradeCashM, cashM)}
                        onChange={(e) => setTradeCashM(Number(e.target.value))}
                        className="w-32 accent-emerald-400"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {validSquad.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setTradeUserOutId(p.id)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                            tradeUserOutId === p.id
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-800 bg-[#111822] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {p.name} ({p.position} {p.ovr})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(() => {
                  const activeOffer =
                    off.summerRolledClubs[activeClubReel] ??
                    off.summerRolledClubs[0];
                  if (!activeOffer) return null;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {activeOffer.squad.slice(0, 12).map((target) => {
                        const alreadySigned = off.summerSignedPlayerIds.includes(
                          target.player.id,
                        );
                        const cashEval = evaluateOffseasonCashSigning({
                          target,
                          availableCashM: cashM,
                          userRankAtPrevSeason: userRank,
                          championBonusActive: userRank === 1,
                        });
                        const disabled =
                          Boolean(off.pendingHijack) ||
                          off.summerAttemptsRemaining <= 0 ||
                          alreadySigned ||
                          target.isCoreAceNfs ||
                          target.isRetiringLocked;

                        return (
                          <div
                            key={target.player.id}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1018] p-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span className="font-extrabold text-white truncate">
                                    {target.player.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {target.player.mainPositions[0] ?? target.player.position} ·{' '}
                                    {target.player.isLegend
                                      ? target.player.classicEra
                                      : `${getPlayerAge(target.player)}세`}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {target.isCoreAceNfs && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 border border-rose-400/40 px-1.5 py-px text-[9.5px] font-extrabold text-rose-200">
                                      <Lock className="w-2.5 h-2.5" /> NFS
                                    </span>
                                  )}
                                  {target.isRetiringLocked && (
                                    <span className="rounded bg-slate-700 px-1.5 py-px text-[9.5px] font-extrabold text-slate-300">
                                      은퇴 예정
                                    </span>
                                  )}
                                  {target.isShockBargain && (
                                    <span className="rounded bg-amber-500/25 border border-amber-400/50 px-1.5 py-px text-[9.5px] font-extrabold text-amber-200">
                                      🚨 급매 -35%
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right tabular-nums shrink-0">
                                <div className="font-display text-lg font-black text-white leading-none">
                                  {target.player.ovr}
                                </div>
                                <div className="text-[10.5px] font-bold text-emerald-300">
                                  €{cashEval.totalCostM || target.marketValueM}M
                                </div>
                              </div>
                            </div>

                            {totalCount < 16 ? (
                              <button
                                type="button"
                                disabled={disabled || !cashEval.canAttempt}
                                onClick={() =>
                                  offseasonAttemptCashSigning(target.player.id, 0)
                                }
                                className="w-full rounded-lg bg-emerald-500/90 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
                              >
                                {alreadySigned
                                  ? '✓ 영입 완료'
                                  : target.isCoreAceNfs
                                    ? '🔒 판매 불가 (NFS)'
                                    : target.isRetiringLocked
                                      ? '은퇴 예정 · 이적 불가'
                                      : !cashEval.canAttempt
                                        ? cashEval.blockedReason
                                        : `현금 영입 €${cashEval.totalCostM}M (${cashEval.signingChance}%)`}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={
                                  disabled || !tradeUserOutId || activeOffer.isLegendSlot
                                }
                                onClick={() => {
                                  if (!tradeUserOutId) return;
                                  offseasonAttemptSummerTrade({
                                    clubReelIndex: activeOffer.reelIndex,
                                    userSentPlayerIds: [tradeUserOutId],
                                    aiTargetPlayerIds: [target.player.id],
                                    cashOfferM: Math.min(tradeCashM, cashM),
                                  });
                                }}
                                className="w-full rounded-lg border border-sky-400/50 bg-sky-500/15 py-1.5 text-[11px] font-extrabold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
                              >
                                {alreadySigned
                                  ? '✓ 영입 완료'
                                  : activeOffer.isLegendSlot
                                    ? '16명 만석 (빈자리 필요)'
                                    : !tradeUserOutId
                                      ? '상단에서 보낼 선수 선택'
                                      : `1:1 트레이드 제안 (+€${Math.min(tradeCashM, cashM)}M)`}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </section>

          {/* Kickoff Footer with Strict 16-Man + 1 GK Validation */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#111822] p-4">
            <div className="flex items-center gap-2 text-xs">
              {integrity.valid ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-300">
                  <Check className="w-4 h-4" />
                  16인 스쿼드 & GK {gkCount}명 규격 확인 완료!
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
    </div>
  );
}
