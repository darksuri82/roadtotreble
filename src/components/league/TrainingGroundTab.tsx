import {
  ArrowRight,
  Check,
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
  ManagerAvatarConfig,
  ManagerTraitId,
  StaffCoachId,
  UserClubProfile,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { PlayerSeasonStats } from '../../types/league';
import {
  formatPlayerRecordName,
  type Player,
  type PlayerAwakeningRecord,
} from '../../types/player';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';

interface TrainingGroundTabProps {
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation: FormationId;
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId | null;
  managerName?: string;
  managerAvatar?: ManagerAvatarConfig;
  userClub?: UserClubProfile;
  staffCoachId: StaffCoachId | null;
  focusedPlayerIds: string[];
  awakeningProgressByPlayerId: Record<string, number>;
  awakeningPremonitions: Record<string, AwakeningPremonitionRecord>;
  awakenedPlayers: Record<string, PlayerAwakeningRecord>;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  editLocked?: boolean;
  onToggleFocusedPlayer: (playerId: string) => void;
  onInspectPlayer?: (playerId: string) => void;
}

const PACE_STYLE = {
  emerald: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  sky: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  slate: 'border-slate-700 bg-slate-800/80 text-slate-400',
} as const;

/**
 * Refined crisp-pixel Training Ground scene banner showing the club's training pitch,
 * floodlights, clubhouse, mini-goal, cones, manager on the touchline, and 0..2 active trainees.
 */
function PixelTrainingGroundBanner({
  clubName,
  primary,
  secondary,
  managerAvatar,
  trainees,
}: {
  clubName: string;
  primary: string;
  secondary: string;
  managerAvatar: ManagerAvatarConfig;
  trainees: Array<{
    id: string;
    shortName: string;
    isPremonition: boolean;
  }>;
}) {
  const skinTones = ['#f3c9a4', '#d8a378'];
  const hairTones = ['#1e293b', '#451a03'];

  return (
    <div className="relative overflow-hidden rounded-xl border border-emerald-500/25 bg-[#09121a] h-[94px] sm:h-[104px]">
      <svg
        viewBox="0 0 240 76"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="h-full w-full"
        aria-hidden="true"
      >
        {/* Dusk training sky */}
        <rect x="0" y="0" width="240" height="32" fill="#0b1d33" />
        <rect x="0" y="16" width="240" height="16" fill="#10364c" opacity="0.65" />
        <rect x="0" y="26" width="240" height="6" fill="#164e63" opacity="0.45" />

        {/* Subtle pixel clouds */}
        <rect x="22" y="6" width="22" height="3" fill="#bae6fd" opacity="0.18" />
        <rect x="27" y="4" width="12" height="2" fill="#bae6fd" opacity="0.14" />
        <rect x="134" y="8" width="24" height="3" fill="#bae6fd" opacity="0.16" />
        <rect x="140" y="6" width="12" height="2" fill="#bae6fd" opacity="0.12" />

        {/* Twin training floodlight towers */}
        <rect x="52" y="7" width="2" height="25" fill="#334155" />
        <rect x="49" y="5" width="8" height="3" fill="#e2e8f0" />
        <rect x="50" y="6" width="6" height="1" fill="#fef08a" />
        <polygon points="49,8 57,8 78,44 28,44" fill="#fef08a" opacity="0.06" />

        <rect x="184" y="7" width="2" height="25" fill="#334155" />
        <rect x="181" y="5" width="8" height="3" fill="#e2e8f0" />
        <rect x="182" y="6" width="6" height="1" fill="#fef08a" />
        <polygon points="181,8 189,8 210,44 160,44" fill="#fef08a" opacity="0.06" />

        {/* Club Training Clubhouse (left) */}
        <rect x="6" y="17" width="38" height="15" fill="#172030" />
        <rect x="6" y="17" width="38" height="2" fill={primary} />
        <rect x="6" y="19" width="38" height="1" fill={secondary} opacity="0.75" />
        <rect x="11" y="22" width="6" height="4" fill="#38bdf8" opacity="0.55" />
        <rect x="21" y="22" width="6" height="4" fill="#38bdf8" opacity="0.55" />
        <rect x="31" y="22" width="6" height="4" fill="#38bdf8" opacity="0.55" />

        {/* Distant treeline silhouette */}
        {[62, 74, 88, 102, 118, 132, 148, 162, 198, 212, 224].map((tx, idx) => (
          <rect
            key={`tr-${idx}`}
            x={tx}
            y={23 + (idx % 2) * 2}
            width="13"
            height={9 - (idx % 2) * 2}
            fill={idx % 2 === 0 ? '#064e3b' : '#065f46'}
          />
        ))}

        {/* Striped Training Pitch */}
        <rect x="0" y="32" width="240" height="44" fill="#146c3a" />
        {[0, 32, 64, 96, 128, 160, 192, 224].map((sx) => (
          <rect
            key={`grass-${sx}`}
            x={sx}
            y="32"
            width="16"
            height="44"
            fill="#168043"
            opacity="0.55"
          />
        ))}
        {/* Pitch chalk markings */}
        <rect x="0" y="36" width="240" height="1" fill="#f8fafc" opacity="0.55" />
        <rect x="0" y="66" width="240" height="1" fill="#f8fafc" opacity="0.35" />
        <rect x="120" y="36" width="1" height="30" fill="#f8fafc" opacity="0.28" />

        {/* Mini training goal (left) */}
        <rect x="14" y="39" width="22" height="12" fill="#ffffff" opacity="0.08" />
        <rect x="14" y="39" width="22" height="1" fill="#f8fafc" />
        <rect x="14" y="39" width="1" height="12" fill="#f8fafc" />
        <rect x="35" y="39" width="1" height="12" fill="#f8fafc" />
        {[18, 22, 26, 30].map((gx) => (
          <rect key={`netx-${gx}`} x={gx} y="40" width="1" height="11" fill="#e2e8f0" opacity="0.22" />
        ))}
        {[43, 47].map((gy) => (
          <rect key={`nety-${gy}`} x="15" y={gy} width="20" height="1" fill="#e2e8f0" opacity="0.22" />
        ))}

        {/* Agility ladder & orange training cones */}
        <rect x="48" y="55" width="16" height="1" fill="#facc15" opacity="0.6" />
        <rect x="48" y="59" width="16" height="1" fill="#facc15" opacity="0.6" />
        {[48, 52, 56, 60, 64].map((lx) => (
          <rect key={`lad-${lx}`} x={lx} y="55" width="1" height="5" fill="#facc15" opacity="0.6" />
        ))}

        {[78, 126, 168].map((cx, idx) => (
          <g key={`cone-${idx}`}>
            <rect x={cx} y={55 + (idx % 2) * 3} width="4" height="1" fill="#ea580c" />
            <rect x={cx + 1} y={53 + (idx % 2) * 3} width="2" height="2" fill="#f97316" />
          </g>
        ))}

        {/* Portable Tactics Board near manager (right) */}
        <rect x="192" y="39" width="13" height="11" fill="#cbd5e1" />
        <rect x="193" y="40" width="11" height="9" fill="#14532d" />
        <rect x="195" y="43" width="2" height="2" fill="#facc15" />
        <rect x="199" y="45" width="2" height="2" fill="#38bdf8" />
        <rect x="195" y="50" width="1" height="5" fill="#94a3b8" />
        <rect x="201" y="50" width="1" height="5" fill="#94a3b8" />

        {/* Active Pixel Trainees (0, 1, or 2 sprites on the grass) */}
        {trainees.map((t, idx) => {
          const baseX = trainees.length === 1 ? 108 : idx === 0 ? 92 : 142;
          const baseY = idx === 0 ? 42 : 44;
          const skin = skinTones[idx % skinTones.length];
          const hair = hairTones[idx % hairTones.length];
          return (
            <g key={t.id}>
              {/* Electric violet-cyan pixel aura when in Premonition state! */}
              {t.isPremonition && (
                <>
                  <rect x={baseX - 3} y={baseY - 3} width="14" height="20" fill="#a855f7" opacity="0.22" />
                  <rect x={baseX - 2} y={baseY - 2} width="12" height="1" fill="#38bdf8" opacity="0.85" />
                  <rect x={baseX - 2} y={baseY + 16} width="12" height="1" fill="#c084fc" opacity="0.85" />
                  <rect x={baseX - 3} y={baseY + 2} width="1" height="2" fill="#22d3ee" />
                  <rect x={baseX + 10} y={baseY + 5} width="1" height="2" fill="#e879f9" />
                  <rect x={baseX + 4} y={baseY - 5} width="2" height="2" fill="#67e8f9" />
                </>
              )}
              {/* Shadow */}
              <rect x={baseX} y={baseY + 14} width="8" height="2" fill="#052e16" opacity="0.65" />
              {/* Hair & Head */}
              <rect x={baseX + 2} y={baseY} width="4" height="2" fill={hair} />
              <rect x={baseX + 2} y={baseY + 2} width="4" height="3" fill={skin} />
              {/* Club training jersey */}
              <rect x={baseX + 1} y={baseY + 5} width="6" height="5" fill={primary} />
              <rect x={baseX + 2} y={baseY + 6} width="4" height="1" fill={secondary} />
              {/* Shorts & legs */}
              <rect x={baseX + 2} y={baseY + 10} width="4" height="2" fill={secondary} />
              <rect x={baseX + 2} y={baseY + 12} width="1" height="3" fill={skin} />
              <rect x={baseX + 5} y={baseY + 12} width="1" height="3" fill={skin} />
              {/* Football at feet */}
              <rect x={baseX + 9} y={baseY + 12} width="3" height="3" fill="#f8fafc" />
              <rect x={baseX + 10} y={baseY + 13} width="1" height="1" fill="#0f172a" />
            </g>
          );
        })}

        {/* If no trainees yet, leave a neat football in center circle */}
        {trainees.length === 0 && (
          <g>
            <rect x="118" y="51" width="4" height="4" fill="#f8fafc" />
            <rect x="119" y="52" width="2" height="2" fill="#0f172a" />
          </g>
        )}
      </svg>

      {/* Bottom dark scrim for clean readability */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#081018]/90 via-[#081018]/45 to-transparent"
        aria-hidden="true"
      />

      {/* Manager pixel sprite observing on the right touchline */}
      <div className="pointer-events-none absolute right-2 bottom-1.5 flex items-end gap-1.5">
        <div className="rounded-lg border border-white/10 bg-slate-950/75 p-0.5 shadow-lg">
          <PixelManagerAvatar
            avatar={managerAvatar}
            clubPrimaryColor={primary}
            clubSecondaryColor={secondary}
            size={36}
            pose="default"
          />
        </div>
      </div>

      {/* Compact Top-Left Club Training Tag */}
      <div className="pointer-events-none absolute left-2.5 top-2 flex items-center gap-1.5">
        <span className="rounded-md border border-emerald-400/35 bg-slate-950/75 px-2 py-0.5 text-[10px] font-black text-emerald-200 backdrop-blur-xs whitespace-nowrap">
          {clubName} 훈련장
        </span>
        {trainees.length > 0 && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-950/70 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-200 whitespace-nowrap">
            {trainees.map((t) => (t.isPremonition ? `⚡${t.shortName}` : t.shortName)).join(' · ')}
          </span>
        )}
      </div>

      {/* Bottom-left minimal status caption */}
      <div className="pointer-events-none absolute left-2.5 bottom-1.5 text-[10px] font-semibold text-slate-300/95">
        {trainees.length === 0
          ? '좌측 포메이션 시너지를 보며 원석을 훈련장에 투입하세요'
          : '좌측 포메이션에서 포지션·시너지를 맞추면 훈련 효율이 실시간 반영됩니다'}
      </div>
    </div>
  );
}

export function TrainingGroundTab({
  starters,
  bench,
  formation,
  chemistry,
  managerTraitId,
  managerAvatar = DEFAULT_MANAGER_AVATAR,
  userClub,
  staffCoachId,
  focusedPlayerIds,
  awakeningProgressByPlayerId,
  awakeningPremonitions,
  awakenedPlayers,
  allPlayerStats,
  editLocked = false,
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
  const clubPrimary = userClub?.primaryColor ?? '#10b981';
  const clubSecondary = userClub?.secondaryColor ?? '#0f172a';
  const clubName = userClub?.name ?? '구단';

  return (
    <div className="space-y-3 break-keep">
      {/* Pixel Training Ground Visual Scene */}
      <PixelTrainingGroundBanner
        clubName={clubName}
        primary={clubPrimary}
        secondary={clubSecondary}
        managerAvatar={managerAvatar}
        trainees={activeTrainees.map((t) => ({
          id: t.player.id,
          shortName: t.player.name.split(' ').slice(-1)[0] || t.player.name,
          isPremonition: Boolean(t.premonition),
        }))}
      />

      {/* Compact Info Strip + Guide Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1018] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-bold text-slate-300 whitespace-nowrap">
            집중 훈련 슬롯
          </span>
          <span className="rounded border border-teal-400/35 bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-black text-teal-200 tabular-nums whitespace-nowrap">
            {activeTrainees.length} / {MAX_FOCUSED_DEVELOPMENT_PLAYERS}
          </span>
          {staffCoachId === 'sys_potential_dev' && (
            <span className="rounded border border-orange-400/40 bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-200 whitespace-nowrap">
              코치 가속 ×1.20
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[10.5px] font-bold text-slate-300 hover:border-slate-500 hover:text-white transition whitespace-nowrap cursor-pointer"
        >
          <Info className="w-3 h-3 text-cyan-300" />
          {guideOpen ? '가이드 접기' : '육성·각성 가이드'}
        </button>
      </div>

      {/* Collapsible 3-Step Visual Guide */}
      {guideOpen && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0b1018] p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10.5px]">
            <div className="rounded-lg border border-teal-500/25 bg-teal-500/6 p-2 space-y-0.5">
              <div className="font-extrabold text-teal-300">
                1. 훈련장 배치 (≤84, 최대 2명)
              </div>
              <p className="text-slate-300 leading-relaxed">
                <strong className="text-white">주포지션 + 감독 궁합 + 인접 시너지</strong>를 함께 맞춰 출전시켜야 게이지가 빠르게 오릅니다.
              </p>
            </div>
            <div className="rounded-lg border border-violet-400/35 bg-violet-500/8 p-2 space-y-0.5">
              <div className="font-extrabold text-violet-200">
                2. ⚡ 잠재력 꿈틀 (전조)
              </div>
              <p className="text-slate-300 leading-relaxed">
                숙련도 100% 도달 시 전조가 열립니다. 시너지·감독 궁합이 모두 없으면 <strong className="text-slate-100">95%에서 정체</strong>합니다.
              </p>
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/8 p-2 space-y-0.5">
              <div className="font-extrabold text-rose-300">
                3. 🔥 결정적 활약 → 각성
              </div>
              <p className="text-slate-300 leading-relaxed">
                강팀전 고평점 · MOM · 연속 공격포인트(수비/GK 무실점) 시 <strong className="text-white">OVR +3~+8 영구 상승</strong>이 폭발합니다.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400">
            <span>• 시즌 보통 0~3명 각성 (클래식 0%)</span>
            <span>• 미지정 선수도 리그 MVP급 활약 시 자력 각성 가능</span>
            <span>• 훈련장 교체 시 기존 축적도 보존</span>
          </div>
        </div>
      )}

      {/* 2 Dedicated Training Slots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {[0, 1].map((slotIdx) => {
          const trainee = activeTrainees[slotIdx] ?? null;
          if (!trainee) {
            return (
              <div
                key={`empty-slot-${slotIdx}`}
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-[#0b1018]/75 px-3 py-5 text-center"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 text-slate-500">
                  <Plus className="w-3.5 h-3.5" />
                </div>
                <div className="mt-1.5 text-[11.5px] font-bold text-slate-300">
                  훈련 슬롯 {slotIdx + 1} 비어 있음
                </div>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  아래에서 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 원석을 투입하세요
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
              className={`relative rounded-xl p-3 transition ${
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
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[9.5px] font-black text-slate-200 whitespace-nowrap">
                      {player.mainPositions[0] ?? player.position}
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-white group-hover:text-cyan-200 transition truncate">
                      {formatPlayerRecordName(player)}
                    </span>
                    {isPrem && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 px-1.5 py-0.5 text-[9px] font-black text-white shadow-[0_0_8px_rgba(167,139,250,0.65)] whitespace-nowrap">
                        <Zap className="w-2.5 h-2.5" />
                        꿈틀
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] tabular-nums">
                    <span className="font-bold text-slate-300">
                      OVR {player.ovr}
                    </span>
                    {gainText && (
                      <>
                        <ArrowRight className="w-2.5 h-2.5 text-slate-500" />
                        <span className="font-extrabold text-cyan-300 whitespace-nowrap">
                          예상 {gainText}
                        </span>
                      </>
                    )}
                    {stats && stats.appearances > 0 && (
                      <span className="text-slate-400">
                        · {stats.appearances}G {stats.avgRating.toFixed(1)}
                      </span>
                    )}
                  </div>
                </button>

                {!editLocked && (
                  <button
                    type="button"
                    onClick={() => onToggleFocusedPlayer(player.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/90 bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-slate-300 hover:border-rose-400/50 hover:text-rose-200 transition whitespace-nowrap cursor-pointer"
                  >
                    <UserMinus className="w-3 h-3" />
                    해제
                  </button>
                )}
              </div>

              {/* Progress Bar */}
              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px]">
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
                      ? '⚡ 전조 활성 · 결정적 활약 대기'
                      : waitingSupport
                        ? '95% 대기 · 궁합/시너지 필요'
                        : '훈련 숙련도'}
                  </span>
                  <span className="font-mono font-black text-white tabular-nums">
                    {isPrem ? '100%' : `${progress}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90 border border-white/5">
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
              <div className="mt-2 flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
                <span
                  className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                    cond.isNaturalPos
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-900/80 text-slate-500'
                  }`}
                >
                  {cond.isNaturalPos ? '✓주포지션' : cond.isStarter ? '✕비주포' : '·벤치'}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                    cond.hasManagerFit
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-900/80 text-slate-500'
                  }`}
                >
                  {cond.hasManagerFit ? '✓감독궁합' : '·궁합X'}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                    cond.neighborBonus >= 2
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : cond.neighborBonus === 1
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                        : 'border-slate-700 bg-slate-900/80 text-slate-500'
                  }`}
                >
                  시너지+{cond.neighborBonus}
                </span>
                <span
                  className={`ml-auto rounded border px-1.5 py-0.5 whitespace-nowrap ${PACE_STYLE[cond.paceTone]}`}
                >
                  {cond.paceLabel}
                </span>
              </div>

              {isPrem && (
                <div className="mt-2 rounded-lg border border-cyan-400/25 bg-[#091220]/80 px-2 py-1 text-[10px] font-semibold text-cyan-100">
                  {premonition?.hintText ?? buildPremonitionTriggerHint(player.position)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Candidate Roster List (OVR <= 84 Active Prospects) */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-black text-slate-200">
            훈련장 투입 가능 원석 ({eligibleCandidates.length}명)
          </div>
          {isSlotsFull && (
            <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
              슬롯 만석 · 기존 선수 해제 후 교체
            </span>
          )}
        </div>

        {eligibleCandidates.length === 0 ? (
          <div className="rounded-lg border border-slate-800/80 bg-[#0d1420] p-4 text-center text-[11px] text-slate-400">
            추가 투입 가능한 OVR {FOCUSED_DEVELOPMENT_MAX_OVR} 이하 현역 선수가 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {eligibleCandidates.map((entry) => {
              const { player, cond, progress, gainText, isStarter } = entry;
              return (
                <div
                  key={player.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#111822]/90 px-2.5 py-2 hover:border-slate-700 transition"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPlayer?.(player.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`rounded px-1 py-px text-[9px] font-black whitespace-nowrap ${
                          isStarter
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {isStarter ? '선발' : '벤치'}
                      </span>
                      <span className="rounded bg-slate-800 px-1 py-px text-[9px] font-bold text-slate-200 whitespace-nowrap">
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-[11.5px] font-extrabold text-white group-hover:text-cyan-200 truncate">
                        {formatPlayerRecordName(player)}
                      </span>
                      <span className="text-[10.5px] font-black text-slate-300 tabular-nums whitespace-nowrap">
                        {player.ovr}
                      </span>
                      {gainText && (
                        <span className="text-[9.5px] font-bold text-cyan-300 tabular-nums whitespace-nowrap">
                          ({gainText})
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[9px] font-bold">
                      <span
                        className={
                          cond.isNaturalPos ? 'text-emerald-300' : 'text-slate-500'
                        }
                      >
                        {cond.isNaturalPos ? '✓주포' : '·비주포'}
                      </span>
                      <span className="text-slate-700">|</span>
                      <span
                        className={
                          cond.hasManagerFit ? 'text-emerald-300' : 'text-slate-500'
                        }
                      >
                        {cond.hasManagerFit ? '✓궁합' : '·궁합X'}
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
                            {progress}%
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {!editLocked && (
                    <button
                      type="button"
                      disabled={isSlotsFull}
                      onClick={() => onToggleFocusedPlayer(player.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-extrabold transition whitespace-nowrap ${
                        isSlotsFull
                          ? 'border-slate-800 bg-slate-900/60 text-slate-600 cursor-not-allowed'
                          : 'border-teal-400/45 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25 cursor-pointer'
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      투입
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Awakened Hall */}
      {awakenedList.length > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-[#141016] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11.5px] font-black text-rose-300">
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            이번 시즌 포텐 각성 완료 ({awakenedList.length}명)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {awakenedList.map(({ player, awakeningRec }) => (
              <button
                key={player.id}
                type="button"
                onClick={() => onInspectPlayer?.(player.id)}
                className="card-awakened-ember flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:brightness-110 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <Check className="w-3 h-3 text-orange-300 shrink-0" />
                    <span className="text-[11.5px] font-black text-white truncate">
                      {formatPlayerRecordName(player)}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-rose-200/80">
                    {player.mainPositions[0] ?? player.position} · 영구 성장
                  </div>
                </div>
                {awakeningRec && (
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-[11px] font-black text-white">
                      {awakeningRec.originalOvr} →{' '}
                      <span className="text-rose-200">{player.ovr}</span>
                    </div>
                    <div className="text-[9.5px] font-black text-orange-300">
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
