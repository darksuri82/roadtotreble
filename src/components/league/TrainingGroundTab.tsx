import {
  ArrowRight,
  Check,
  Dumbbell,
  Flame,
  Info,
  Plus,
  Sparkles,
  UserMinus,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildPremonitionTriggerHint,
  evaluateFocusedDevConditionStatus,
  FOCUSED_DEVELOPMENT_MAX_OVR,
  getAwakeningExpectedGainRange,
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
  PREMONITION_PROGRESS_THRESHOLD,
} from '../../engine/awakeningEngine';
import type {
  AwakeningPremonitionRecord,
  ChemistryResult,
  FormationId,
  ManagerTraitId,
  StaffCoachId,
} from '../../types/game';
import type { PlayerSeasonStats } from '../../types/league';
import {
  formatPlayerRecordName,
  type Player,
  type PlayerAwakeningRecord,
} from '../../types/player';

interface TrainingGroundTabProps {
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation: FormationId;
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId | null;
  staffCoachId: StaffCoachId | null;
  focusedPlayerIds: string[];
  awakeningProgressByPlayerId: Record<string, number>;
  awakeningPremonitions: Record<string, AwakeningPremonitionRecord>;
  awakenedPlayers: Record<string, PlayerAwakeningRecord>;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  onToggleFocusedPlayer: (playerId: string) => void;
  onInspectPlayer?: (playerId: string) => void;
}

const PACE_STYLE = {
  emerald: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  sky: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  slate: 'border-slate-700 bg-slate-800/80 text-slate-400',
} as const;

export function TrainingGroundTab({
  starters,
  bench,
  formation,
  chemistry,
  managerTraitId,
  staffCoachId,
  focusedPlayerIds,
  awakeningProgressByPlayerId,
  awakeningPremonitions,
  awakenedPlayers,
  allPlayerStats,
  onToggleFocusedPlayer,
  onInspectPlayer,
}: TrainingGroundTabProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  const squadEntries = useMemo(() => {
    const list: Array<{
      player: Player;
      slotIndex: number | null;
      isStarter: boolean;
    }> = [];
    starters.forEach((p, idx) => {
      if (p) list.push({ player: p, slotIndex: idx, isStarter: true });
    });
    bench.forEach((p) => {
      if (p) list.push({ player: p, slotIndex: null, isStarter: false });
    });

    return list.map((item) => {
      const st =
        allPlayerStats[item.player.id] ??
        allPlayerStats[`user::${item.player.id}`];
      const slotSyn =
        item.slotIndex !== null
          ? (chemistry.slotSynergies[item.slotIndex] ?? null)
          : null;
      const cond = evaluateFocusedDevConditionStatus({
        player: item.player,
        slotIndex: item.slotIndex,
        formation,
        slotSynergy: slotSyn,
        managerTraitId,
        staffCoachId,
        seasonAvgRating: st?.avgRating ?? 0,
      });
      const eligible = isEligibleForFocusedDevelopment(
        item.player,
        awakenedPlayers,
      );
      const isFocused = focusedPlayerIds.includes(item.player.id);
      const premonition = awakeningPremonitions[item.player.id] ?? null;
      const awakeningRec =
        item.player.awakening ?? awakenedPlayers[item.player.id] ?? null;
      const progress = Math.min(
        PREMONITION_PROGRESS_THRESHOLD,
        Math.max(0, awakeningProgressByPlayerId[item.player.id] ?? 0),
      );
      const gainRange = getAwakeningExpectedGainRange(item.player.ovr);
      const gainText =
        gainRange.max > 0
          ? gainRange.min === gainRange.max
            ? `+${gainRange.min}`
            : `+${gainRange.min}~+${gainRange.max}`
          : '';
      return {
        ...item,
        stats: st,
        cond,
        eligible,
        isFocused,
        premonition,
        awakeningRec,
        progress,
        gainText,
      };
    });
  }, [
    starters,
    bench,
    formation,
    chemistry.slotSynergies,
    managerTraitId,
    staffCoachId,
    focusedPlayerIds,
    awakeningProgressByPlayerId,
    awakeningPremonitions,
    awakenedPlayers,
    allPlayerStats,
  ]);

  const activeTrainees = useMemo(
    () =>
      focusedPlayerIds
        .map((id) => squadEntries.find((e) => e.player.id === id))
        .filter((e): e is NonNullable<typeof e> => Boolean(e)),
    [focusedPlayerIds, squadEntries],
  );

  const eligibleCandidates = useMemo(
    () =>
      squadEntries
        .filter((e) => e.eligible && !e.isFocused)
        .sort((a, b) => {
          if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
          if (a.cond.metCoreCount !== b.cond.metCoreCount) {
            return b.cond.metCoreCount - a.cond.metCoreCount;
          }
          if (a.progress !== b.progress) return b.progress - a.progress;
          return b.player.ovr - a.player.ovr;
        }),
    [squadEntries],
  );

  const awakenedList = useMemo(
    () => squadEntries.filter((e) => Boolean(e.awakeningRec)),
    [squadEntries],
  );

  const isSlotsFull = activeTrainees.length >= MAX_FOCUSED_DEVELOPMENT_PLAYERS;

  return (
    <div className="space-y-4 break-keep">
      {/* Compact Header + Rules Toggle */}
      <div className="rounded-2xl border border-slate-800 bg-[#111822] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-400/35 bg-teal-500/12 text-teal-300">
              <Dumbbell className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white whitespace-nowrap">
                  전용 훈련장 · 집중 육성
                </h2>
                <span className="rounded-md border border-teal-400/35 bg-teal-500/15 px-2 py-0.5 text-[10.5px] font-black text-teal-200 tabular-nums whitespace-nowrap">
                  배치 {activeTrainees.length} / {MAX_FOCUSED_DEVELOPMENT_PLAYERS}
                </span>
                {staffCoachId === 'sys_potential_dev' && (
                  <span className="rounded-md border border-orange-400/40 bg-orange-500/15 px-2 py-0.5 text-[10px] font-extrabold text-orange-200 whitespace-nowrap">
                    잠재력 코치 가속 ×1.20
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 원석을 훈련장에 보내 조건을 맞추면{' '}
                <span className="text-violet-300 font-bold">잠재력 꿈틀</span>을 거쳐{' '}
                <span className="text-rose-300 font-bold">영구 각성</span>으로 이어집니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:border-slate-500 hover:text-white transition whitespace-nowrap cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-cyan-300" />
            {guideOpen ? '가이드 접기' : '육성·각성 가이드'}
          </button>
        </div>

        {/* 3-Step Visual Guide (collapsible, clean & zero clutter) */}
        {guideOpen && (
          <div className="rounded-xl border border-slate-800/90 bg-[#0b1018] p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg border border-teal-500/25 bg-teal-500/6 p-2.5 space-y-1">
                <div className="font-extrabold text-teal-300">
                  1단계 · 훈련장 배치 (최대 2명)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  OVR 84 이하 현역 원석을 배치하세요. <strong className="text-white">주포지션 + 감독 궁합 + 인접 시너지</strong>를 함께 맞춰야 게이지가 빠르게 오릅니다.
                </p>
              </div>
              <div className="rounded-lg border border-violet-400/35 bg-violet-500/8 p-2.5 space-y-1">
                <div className="font-extrabold text-violet-200">
                  2단계 · ⚡ 잠재력 꿈틀 (전조)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  출전과 활약으로 게이지 100% 도달 시 전조가 열립니다. <strong className="text-slate-100">주포지션만 맞고 시너지·감독 궁합이 모두 없으면 95%에서 정체</strong>합니다.
                </p>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/8 p-2.5 space-y-1">
                <div className="font-extrabold text-rose-300">
                  3단계 · 🔥 결정적 활약 → 영구 각성
                </div>
                <p className="text-slate-300 leading-relaxed">
                  꿈틀 상태에서 <strong className="text-white">강팀전 고평점 · MOM · 연속 공격포인트(수비/GK 무실점)</strong> 활약 시 OVR +3~+8 영구 상승이 폭발합니다.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-slate-400 pt-0.5">
              <span>• 시즌 팀당 보통 0~3명 각성 (클래식 레전드 0%)</span>
              <span>• 미지정 선수는 리그 MVP급 압도적 활약 시 자력 각성 가능</span>
              <span>• 훈련장 선수는 언제든 자유롭게 교체 가능 (축적도 유지)</span>
            </div>
          </div>
        )}

        {/* 2 Dedicated Training Slots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[0, 1].map((slotIdx) => {
            const trainee = activeTrainees[slotIdx] ?? null;
            if (!trainee) {
              return (
                <div
                  key={`empty-slot-${slotIdx}`}
                  className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-[#0b1018]/75 px-4 py-6 text-center"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-500">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-300">
                    훈련 슬롯 {slotIdx + 1} 비어 있음
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-500">
                    아래 스쿼드에서 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 원석을 투입하세요
                  </p>
                </div>
              );
            }

            const { player, cond, premonition, progress, gainText, stats } = trainee;
            const isPrem = Boolean(premonition);
            const waitingSupport = !isPrem && progress >= 95 && !cond.canReachPremonition;

            return (
              <div
                key={player.id}
                className={`relative rounded-xl p-3.5 transition ${
                  isPrem
                    ? 'card-premonition-aura'
                    : 'border border-teal-500/35 bg-gradient-to-br from-[#0e1b22] via-[#0e1520] to-[#111822]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer?.(player.id)}
                    className="min-w-0 text-left cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-black text-slate-200 whitespace-nowrap">
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-sm font-black text-white group-hover:text-cyan-200 transition truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                      {isPrem && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 px-2 py-0.5 text-[9.5px] font-black text-white shadow-[0_0_10px_rgba(167,139,250,0.65)] whitespace-nowrap">
                          <Zap className="w-2.5 h-2.5" />
                          잠재력 꿈틀
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                      <span className="font-bold text-slate-300">
                        OVR {player.ovr}
                      </span>
                      {gainText && (
                        <>
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                          <span className="font-extrabold text-cyan-300 whitespace-nowrap">
                            예상 {gainText}
                          </span>
                        </>
                      )}
                      {stats && stats.appearances > 0 && (
                        <span className="text-slate-400">
                          · {stats.appearances}경기 평점 {stats.avgRating.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFocusedPlayer(player.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/90 bg-slate-900/90 px-2 py-1 text-[10.5px] font-bold text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition whitespace-nowrap cursor-pointer"
                  >
                    <UserMinus className="w-3 h-3" />
                    해제
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span
                      className={`font-bold ${
                        isPrem
                          ? 'text-cyan-200'
                          : waitingSupport
                            ? 'text-amber-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {isPrem
                        ? '⚡ 전조 활성 — 결정적 활약 대기'
                        : waitingSupport
                          ? '95% 대기 · 감독 궁합 또는 인접 시너지 필요'
                          : '훈련 숙련도'}
                    </span>
                    <span className="font-mono font-black text-white tabular-nums">
                      {isPrem ? '100%' : `${progress}%`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/90 border border-white/5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isPrem
                          ? 'bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400'
                          : waitingSupport
                            ? 'bg-amber-400'
                            : 'bg-gradient-to-r from-teal-500 to-emerald-400'
                      }`}
                      style={{ width: `${isPrem ? 100 : progress}%` }}
                    />
                  </div>
                </div>

                {/* Live Condition Checklist */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 whitespace-nowrap ${
                      cond.isNaturalPos
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-700 bg-slate-900/80 text-slate-500'
                    }`}
                  >
                    {cond.isNaturalPos ? '✓ 주포지션' : cond.isStarter ? '✕ 비주포지션' : '· 벤치'}
                  </span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 whitespace-nowrap ${
                      cond.hasManagerFit
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-700 bg-slate-900/80 text-slate-500'
                    }`}
                  >
                    {cond.hasManagerFit ? '✓ 감독 궁합' : '· 감독 불일치'}
                  </span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 whitespace-nowrap ${
                      cond.neighborBonus >= 2
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : cond.neighborBonus === 1
                          ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                          : 'border-slate-700 bg-slate-900/80 text-slate-500'
                    }`}
                  >
                    {cond.neighborBonus >= 1
                      ? `✓ 시너지 +${cond.neighborBonus}`
                      : '· 시너지 0'}
                  </span>
                  <span
                    className={`ml-auto rounded-md border px-1.5 py-0.5 whitespace-nowrap ${PACE_STYLE[cond.paceTone]}`}
                  >
                    {cond.paceLabel}
                  </span>
                </div>

                {isPrem && (
                  <div className="mt-2 rounded-lg border border-cyan-400/25 bg-[#091220]/80 px-2.5 py-1.5 text-[10.5px] font-semibold text-cyan-100">
                    {premonition?.hintText ?? buildPremonitionTriggerHint(player.position)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Candidate Roster List (OVR <= 84 Active Prospects) */}
      <div className="rounded-2xl border border-slate-800 bg-[#111822] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-white">
              훈련장 투입 가능 원석 ({eligibleCandidates.length}명)
            </h3>
            <p className="text-[10.5px] text-slate-400 mt-0.5">
              주포지션 · 감독 궁합 · 인접 시너지가 많이 맞을수록 전조 진입과 각성 확률이 높아집니다.
            </p>
          </div>
          {isSlotsFull && (
            <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-slate-400 whitespace-nowrap">
              슬롯 만석 · 기존 선수 해제 후 교체
            </span>
          )}
        </div>

        {eligibleCandidates.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-5 text-center text-xs text-slate-400">
            추가 투입 가능한 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 선수가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {eligibleCandidates.map((entry) => {
              const { player, cond, progress, gainText, isStarter } = entry;
              return (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-[#0b1018] px-3 py-2.5 hover:border-slate-700 transition"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPlayer?.(player.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-black whitespace-nowrap ${
                          isStarter
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {isStarter ? '선발' : '벤치'}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-200 whitespace-nowrap">
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-xs font-extrabold text-white group-hover:text-cyan-200 truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                      <span className="text-[11px] font-black text-slate-300 tabular-nums whitespace-nowrap">
                        {player.ovr}
                      </span>
                      {gainText && (
                        <span className="text-[10px] font-bold text-cyan-300 tabular-nums whitespace-nowrap">
                          ({gainText})
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
                      <span
                        className={
                          cond.isNaturalPos ? 'text-emerald-300' : 'text-slate-500'
                        }
                      >
                        {cond.isNaturalPos ? '✓주포지션' : '·비주포지션'}
                      </span>
                      <span className="text-slate-700">|</span>
                      <span
                        className={
                          cond.hasManagerFit ? 'text-emerald-300' : 'text-slate-500'
                        }
                      >
                        {cond.hasManagerFit ? '✓감독궁합' : '·감독무관'}
                      </span>
                      <span className="text-slate-700">|</span>
                      <span
                        className={
                          cond.neighborBonus >= 2
                            ? 'text-emerald-300'
                            : cond.neighborBonus === 1
                              ? 'text-sky-300'
                              : 'text-slate-500'
                        }
                      >
                        시너지+{cond.neighborBonus}
                      </span>
                      {progress > 0 && (
                        <>
                          <span className="text-slate-700">|</span>
                          <span className="text-teal-300 tabular-nums">
                            축적 {progress}%
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isSlotsFull}
                    onClick={() => onToggleFocusedPlayer(player.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold transition whitespace-nowrap ${
                      isSlotsFull
                        ? 'border-slate-800 bg-slate-900/60 text-slate-600 cursor-not-allowed'
                        : 'border-teal-400/45 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25 cursor-pointer'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    투입
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Awakened Hall (if any player already awakened this season) */}
      {awakenedList.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-[#141016] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-rose-300">
            <Flame className="w-4 h-4 text-orange-400" />
            이번 시즌 포텐 각성 완료 ({awakenedList.length}명)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {awakenedList.map(({ player, awakeningRec }) => (
              <button
                key={player.id}
                type="button"
                onClick={() => onInspectPlayer?.(player.id)}
                className="card-awakened-ember flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left cursor-pointer hover:brightness-110 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3 h-3 text-orange-300 shrink-0" />
                    <span className="text-xs font-black text-white truncate">
                      {formatPlayerRecordName(player)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-rose-200/80">
                    {player.mainPositions[0] ?? player.position} · 영구 성장 완료
                  </div>
                </div>
                {awakeningRec && (
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-xs font-black text-white">
                      {awakeningRec.originalOvr} →{' '}
                      <span className="text-rose-200">{player.ovr}</span>
                    </div>
                    <div className="text-[10px] font-black text-orange-300">
                      +{awakeningRec.ovrGain}
                    </div>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
