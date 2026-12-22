import {
  Award,
  Coins,
  Crown,
  Flame,
  Medal,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { isAwakeningRecordFromSeason } from '../../engine/awakeningEngine';
import { useMemo, useState } from 'react';
import {
  evaluateManagerTeamEffect,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { formatFormationShort } from '../../data/formations';
import {
  FFP_TIER1_CHEM_PENALTY,
  FFP_TIER1_SCORE_PENALTY_PCT,
  FFP_TIER1_WINDOW1_MAX_ATTEMPTS,
  FFP_TIER1_WINTER_MAX_ACQUISITIONS,
  FFP_TIER2_CHEM_PENALTY,
  FFP_TIER2_SCORE_PENALTY_PCT,
  FFP_TIER2_WINDOW2_MAX_ATTEMPTS,
  UNCAPPED_BUDGET_M,
} from '../../engine/budgetEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
} from '../../engine/chemistryEngine';
import { STAFF_COACHES } from '../../engine/staffCoachEngine';
import { getPlayerAllStintsTotal } from '../../engine/standingsEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { generateMpClubTeamStory } from '../../engine/teamStoryEngine';
import { formatDecimal1, formatSignedDelta1 } from '../../utils/numberFormat';
import type {
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  SeasonBudgetState,
  StaffCoachId,
  UserClubProfile,
} from '../../types/game';
import type {
  PlayerSeasonStats,
  StandingRow,
  TacticId,
} from '../../types/league';
import type { TeamSeasonStory } from '../../types/legacy';
import { formatPlayerRecordName } from '../../types/player';
import type { Player, SubPosition } from '../../types/player';
import { JerseySvg } from './JerseySvg';
import { PitchBoard } from './PitchBoard';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { TeamIntroBanner, TeamStoryTab } from './TeamStoryTab';

export interface TeamArchiveHonorBadge {
  label: string;
  tone?: 'gold' | 'emerald' | 'sky' | 'rose' | 'slate';
  icon?: 'trophy' | 'crown' | 'medal' | 'spark';
}

const HONOR_ICON = { trophy: Trophy, crown: Crown, medal: Medal, spark: Sparkles } as const;

export interface TeamSeasonArchiveTabProps {
  /** Milestone subtitle (e.g. "정규리그 종료 시점 스쿼드" vs "UCL 포함 통합 최종 스쿼드") */
  milestoneLabel: string;
  club: Pick<
    UserClubProfile,
    'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'pattern'
  >;
  managerName: string;
  managerAvatar?: ManagerAvatarConfig;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  budgetState?: SeasonBudgetState | null;
  formation: FormationId;
  tactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  leagueName: string;
  leagueRank?: number;
  standingRow?: StandingRow | null;
  cupResultLabel?: string | null;
  uclResultLabel?: string | null;
  seasonScore?: { totalScore: number; grade: string } | null;
  honors?: TeamArchiveHonorBadge[];
  /** Season stats rows belonging to this team's players (league or merged league+cup+ucl) */
  teamStats: PlayerSeasonStats[];
  /** Optional pre-built rich solo/MP TeamSeasonStory (auto-synthesized if omitted) */
  teamStory?: TeamSeasonStory | null;
  /** Optional MP H2H record for richer auto-generated MP team story */
  h2hSummary?: { wins: number; draws: number; losses: number } | null;
  /** Optional current Dynasty season number (1..3) for awakening separation */
  currentSeasonNumber?: number;
  /** Optional list of player IDs awakened specifically in this season */
  thisSeasonAwakenedIds?: string[];
  /** When true (e.g. multiplayer), isolate PitchBoard from single-player GameContext */
  isolateFromGameContext?: boolean;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
  onInspectStats?: (stats: PlayerSeasonStats) => void;
}

function honorToneClass(tone: TeamArchiveHonorBadge['tone']): string {
  switch (tone) {
    case 'gold':
      return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
    case 'emerald':
      return 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200';
    case 'sky':
      return 'border-sky-400/40 bg-sky-500/12 text-sky-200';
    case 'rose':
      return 'border-rose-500/40 bg-rose-500/12 text-rose-200';
    default:
      return 'border-line-strong bg-raised/80 text-slate-200';
  }
}

export function TeamSeasonArchiveTab({
  milestoneLabel,
  club,
  managerName,
  managerAvatar,
  managerTraitId,
  staffCoachId = null,
  budgetState = null,
  formation,
  tactic,
  starters,
  bench,
  leagueName,
  leagueRank,
  standingRow,
  cupResultLabel,
  uclResultLabel,
  seasonScore,
  honors = [],
  teamStats,
  teamStory = null,
  h2hSummary = null,
  currentSeasonNumber = 1,
  thisSeasonAwakenedIds,
  isolateFromGameContext = false,
  onInspectPlayer,
  onInspectStats,
}: TeamSeasonArchiveTabProps) {
  const [archiveSubTab, setArchiveSubTab] = useState<'squad' | 'story'>('squad');
  const filledStarters = useMemo(
    () => starters.filter((p): p is Player => p !== null),
    [starters],
  );
  const allSquadPlayers = useMemo(
    () =>
      [...starters, ...bench].filter((p): p is Player => p !== null),
    [starters, bench],
  );

  const ffpChemPenalty = budgetState ? budgetState.chemPenalty : 0;

  const chemistry = useMemo(
    () =>
      calculateChemistry(
        formation,
        filledStarters,
        tactic,
        managerTraitId,
        undefined,
        {
          userClubName: club.name,
          ffpChemPenalty,
          staffCoachId,
        },
      ),
    [formation, filledStarters, tactic, managerTraitId, ffpChemPenalty, staffCoachId, club.name],
  );

  const ratings = useMemo(
    () =>
      calculateTeamRatings(
        formation,
        filledStarters,
        chemistry.total,
        managerTraitId,
        chemistry.slotSynergies,
        tactic,
        staffCoachId,
      ),
    [formation, filledStarters, chemistry, managerTraitId, tactic, staffCoachId],
  );

  const managerEffect = useMemo(
    () =>
      managerTraitId
        ? evaluateManagerTeamEffect({
            traitId: managerTraitId,
            starters: filledStarters,
            tactic,
          })
        : null,
    [managerTraitId, filledStarters, tactic],
  );

  const managerTrait = managerTraitId ? MANAGER_TRAITS[managerTraitId] : null;
  const staffCoach = staffCoachId ? STAFF_COACHES[staffCoachId] : null;
  const tacticName = TACTICS[tactic]?.shortName ?? tactic;

  const { awakenedList, priorAwakenedList } = useMemo(() => {
    const idSet = thisSeasonAwakenedIds ? new Set(thisSeasonAwakenedIds) : null;
    const thisSeason: Player[] = [];
    const priorSeasons: Player[] = [];
    for (const p of allSquadPlayers) {
      if (!p.awakening) continue;
      // v11.3.0: the season stamp decides; the id list only rescues legacy unstamped records
      const isCurrent =
        isAwakeningRecordFromSeason(p.awakening, currentSeasonNumber) ||
        (p.awakening.awakenedSeasonNumber === undefined && Boolean(idSet?.has(p.id)));
      if (isCurrent) thisSeason.push(p);
      else priorSeasons.push(p);
    }
    thisSeason.sort((a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0));
    priorSeasons.sort((a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0));
    return { awakenedList: thisSeason, priorAwakenedList: priorSeasons };
  }, [allSquadPlayers, thisSeasonAwakenedIds, currentSeasonNumber]);

  const topScorer = useMemo(() => {
    const sorted = [...teamStats]
      .filter((s) => s.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.avgRating - a.avgRating);
    return sorted[0] ?? null;
  }, [teamStats]);

  const topAssister = useMemo(() => {
    const sorted = [...teamStats]
      .filter((s) => s.assists > 0)
      .sort((a, b) => b.assists - a.assists || b.goals - a.goals || b.avgRating - a.avgRating);
    return sorted[0] ?? null;
  }, [teamStats]);

  const topRated = useMemo(() => {
    const qualified = teamStats.filter((s) => s.appearances >= 3);
    const pool = qualified.length > 0 ? qualified : teamStats.filter((s) => s.appearances > 0);
    const sorted = [...pool].sort(
      (a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists),
    );
    return sorted[0] ?? null;
  }, [teamStats]);

  // Solo and multiplayer enforce FFP differently: one winter window against three numbered windows.
  const ffpBadge = useMemo(() => {
    if (!budgetState) return null;
    if (budgetState.ffpTier === 2) {
      return {
        label: `FFP 2단계 (+${budgetState.excessPct}%)`,
        sub: `${
          isolateFromGameContext
            ? `영입은 2차에 ${FFP_TIER2_WINDOW2_MAX_ATTEMPTS}회만`
            : '겨울 현금 영입 불가'
        } · 케미 -${FFP_TIER2_CHEM_PENALTY} · 점수 -${FFP_TIER2_SCORE_PENALTY_PCT}%`,
        cls: 'bg-rose-500/15 text-rose-200',
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
      };
    }
    if (budgetState.ffpTier === 1) {
      return {
        label: `FFP 1단계 (+${budgetState.excessPct}%)`,
        sub: `${
          isolateFromGameContext
            ? `이적시장마다 ${FFP_TIER1_WINDOW1_MAX_ATTEMPTS}회`
            : `겨울 영입 ${FFP_TIER1_WINTER_MAX_ACQUISITIONS}건까지`
        } · 케미 -${FFP_TIER1_CHEM_PENALTY} · 점수 -${FFP_TIER1_SCORE_PENALTY_PCT}%`,
        cls: 'bg-amber-500/15 text-amber-200',
        icon: <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />,
      };
    }
    // story mode has no draft budget at all: only the money left for the winter market is real
    if (budgetState.capM >= UNCAPPED_BUDGET_M) {
      return {
        label: `남은 이적 자금 €${budgetState.transferCashM}M`,
        sub: null,
        cls: 'bg-emerald-500/10 text-emerald-200',
        icon: <Coins className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
      };
    }
    return {
      label: `예산 준수 (€${budgetState.initialSpentM}M / €${budgetState.capM}M)`,
      sub: `남은 이적 자금 €${budgetState.transferCashM}M`,
      cls: 'bg-emerald-500/10 text-emerald-200',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
    };
  }, [budgetState, isolateFromGameContext]);

  return (
    <div className="space-y-4">
      {/* 1) Club, Manager, Staff Coach & FFP Header Card */}
      <section className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <JerseySvg
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              pattern={club.pattern}
              label={club.shortName}
              size={48}
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hud-chip border-emerald-500/30 bg-emerald-500/12 text-emerald-300">
                  {milestoneLabel}
                </span>
                <span className="hud-chip">
                  {formatFormationShort(formation)} · {tacticName}
                </span>
              </div>
              <h2 className="mt-1 truncate text-base sm:text-xl font-black text-white">
                {club.name}
              </h2>
            </div>
          </div>

          {/* Effective Team Ratings Summary */}
          {(() => {
            const starterBaseAvg =
              filledStarters.length > 0
                ? Math.round(
                    (filledStarters.reduce((acc, p) => acc + p.ovr, 0) /
                      filledStarters.length) *
                      10,
                  ) / 10
                : 0;
            const squadBaseAvg =
              allSquadPlayers.length > 0
                ? Math.round(
                    (allSquadPlayers.reduce((acc, p) => acc + p.ovr, 0) /
                      allSquadPlayers.length) *
                      10,
                  ) / 10
                : 0;
            const effectiveTotalOvr =
              Math.round(
                ((ratings.effectiveAtt +
                  ratings.effectiveMid +
                  ratings.effectiveDef) /
                  3) *
                  10,
              ) / 10;
            const effectiveDelta =
              Math.round((effectiveTotalOvr - starterBaseAvg) * 10) / 10;
            return (
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <div
                  title={`선발 11인 기본 평균 OVR ${starterBaseAvg.toFixed(1)} · 전체 ${allSquadPlayers.length}인 스쿼드 평균 ${squadBaseAvg.toFixed(1)}`}
                  className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs"
                >
                  <span className="text-slate-400">선발 OVR</span>
                  <strong className="font-display text-sm text-slate-100">
                    {starterBaseAvg.toFixed(1)}
                  </strong>
                  <span className="text-slate-600">→</span>
                  <span className="text-emerald-400 font-bold">실효</span>
                  <strong className="font-display text-sm text-emerald-300">
                    {formatDecimal1(effectiveTotalOvr)}
                  </strong>
                  {Math.abs(effectiveDelta) >= 0.05 && (
                    <span
                      className={`rounded px-1 py-px text-[10px] font-black tabular-nums ${
                        effectiveDelta > 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {formatSignedDelta1(effectiveDelta, '0.0')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs tabular-nums">
                  <span className="text-slate-400">ATT</span>
                  <strong className="font-display text-sm text-white">
                    {formatDecimal1(ratings.effectiveAtt)}
                  </strong>
                  <span className="text-slate-600">/</span>
                  <span className="text-slate-400">MID</span>
                  <strong className="font-display text-sm text-white">
                    {formatDecimal1(ratings.effectiveMid)}
                  </strong>
                  <span className="text-slate-600">/</span>
                  <span className="text-slate-400">DEF</span>
                  <strong className="font-display text-sm text-white">
                    {formatDecimal1(ratings.effectiveDef)}
                  </strong>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-extrabold text-emerald-200 whitespace-nowrap">
                  케미 {chemistry.total}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Coaching Staff & FFP Row */}
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {/* Head Manager */}
          <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-raised">
              <PixelManagerAvatar
                avatar={managerAvatar}
                clubPrimaryColor={club.primaryColor}
                clubSecondaryColor={club.secondaryColor}
                size={40}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-emerald-400 whitespace-nowrap">
                  감독
                </span>
                {managerEffect && managerEffect.targetCount > 0 && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-px text-[10px] font-black text-amber-300 tabular-nums whitespace-nowrap">
                    ★ {Math.min(managerEffect.matchedCount, managerEffect.targetCount)}/
                    {managerEffect.targetCount}
                  </span>
                )}
              </div>
              <div className="truncate text-xs font-extrabold text-white">
                {managerName}
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {managerTrait ? managerTrait.name : '특성 없음'}
              </div>
            </div>
          </div>

          {/* Hired Assistant Staff Coach */}
          <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
            {staffCoach ? (
              <>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-raised">
                  <PixelManagerAvatar
                    avatar={staffCoach.avatar}
                    clubPrimaryColor={staffCoach.clubPrimaryColor}
                    clubSecondaryColor={staffCoach.clubSecondaryColor}
                    size={40}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap">
                      수석코치 · {staffCoach.categoryLabel}
                    </span>
                  </div>
                  <div className="truncate text-xs font-extrabold text-white">
                    {staffCoach.name} ({staffCoach.roleTitle})
                  </div>
                  <div className="truncate text-[11px] text-emerald-300/90">
                    {staffCoach.shortBadge}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2.5 text-slate-500">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-raised">
                  <UserCheck className="w-4 h-4 text-slate-600" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500">수석코치</div>
                  <div className="text-xs font-semibold text-slate-400">없음</div>
                </div>
              </div>
            )}
          </div>

          {/* FFP / Budget Status */}
          <div className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-3">
            {ffpBadge ? (
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  {ffpBadge.icon}
                  <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                    재정
                  </span>
                </div>
                <div
                  className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap tabular-nums ${ffpBadge.cls}`}
                >
                  {ffpBadge.label}
                </div>
                {ffpBadge.sub && (
                  <div className="text-[10.5px] text-slate-400 break-keep">
                    {ffpBadge.sub}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-500">재정</div>
                <div className="text-xs font-semibold text-slate-400">기록 없음</div>
              </div>
            )}
          </div>
        </div>

        {/* Compact 1~2 line Team Identity Intro */}
        {(() => {
          const starterBaseAvg =
            filledStarters.length > 0
              ? Math.round(
                  (filledStarters.reduce((acc, p) => acc + p.ovr, 0) /
                    filledStarters.length) *
                    10,
                ) / 10
              : 0;
          const effectiveTotalOvr =
            Math.round(
              ((ratings.effectiveAtt +
                ratings.effectiveMid +
                ratings.effectiveDef) /
                3) *
                10,
            ) / 10;
          const resolvedStory =
            teamStory ??
            generateMpClubTeamStory({
              clubName: club.name,
              managerName,
              managerTraitId,
              staffCoachId,
              formation,
              tactic,
              leagueName,
              leagueRank,
              standingRow,
              cupResultLabel: cupResultLabel ?? undefined,
              uclResultLabel: uclResultLabel ?? undefined,
              starters,
              bench,
              baseAvgOvr: starterBaseAvg,
              effectiveOvr: effectiveTotalOvr,
              chemistry: chemistry.total,
              ffpTier: budgetState?.ffpTier,
              teamStats,
              h2hSummary,
            });
          return <TeamIntroBanner intro={resolvedStory.intro} compact />;
        })()}
      </section>

      {/* Lightweight Sub-Tab Bar: Squad & Metrics vs Team Story */}
      <div className="flex items-center gap-4 border-b border-line">
        <button
          type="button"
          onClick={() => setArchiveSubTab('squad')}
          className={`-mb-px inline-flex min-h-[36px] items-center border-b-2 px-1 text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
            archiveSubTab === 'squad'
              ? 'border-emerald-400 text-emerald-200'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          스쿼드 · 기록
        </button>
        <button
          type="button"
          onClick={() => setArchiveSubTab('story')}
          className={`-mb-px inline-flex min-h-[36px] items-center border-b-2 px-1 text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
            archiveSubTab === 'story'
              ? 'border-amber-400 text-amber-200'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          팀 스토리
        </button>
      </div>

      {archiveSubTab === 'story' ? (
        (() => {
          const starterBaseAvg =
            filledStarters.length > 0
              ? Math.round(
                  (filledStarters.reduce((acc, p) => acc + p.ovr, 0) /
                    filledStarters.length) *
                    10,
                ) / 10
              : 0;
          const effectiveTotalOvr =
            Math.round(
              ((ratings.effectiveAtt +
                ratings.effectiveMid +
                ratings.effectiveDef) /
                3) *
                10,
            ) / 10;
          const resolvedStory =
            teamStory ??
            generateMpClubTeamStory({
              clubName: club.name,
              managerName,
              managerTraitId,
              staffCoachId,
              formation,
              tactic,
              leagueName,
              leagueRank,
              standingRow,
              cupResultLabel: cupResultLabel ?? undefined,
              uclResultLabel: uclResultLabel ?? undefined,
              starters,
              bench,
              baseAvgOvr: starterBaseAvg,
              effectiveOvr: effectiveTotalOvr,
              chemistry: chemistry.total,
              ffpTier: budgetState?.ffpTier,
              teamStats,
              h2hSummary,
            });
          return (
            <TeamStoryTab
              story={resolvedStory}
              clubName={club.name}
              showIntroBanner={false}
            />
          );
        })()
      ) : (
      /* 2) Formation Pitch View (Left) + Record / Leaders / Awakened / Honors (Right) */
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Left: Read-Only PitchBoard with Starting XI + Bench */}
        <div className="lg:col-span-7">
          <PitchBoard
            formation={formation}
            starters={starters}
            bench={bench}
            chemistry={chemistry}
            managerTraitId={managerTraitId}
            staffCoachId={staffCoachId}
            showStaffCoachBadge={false}
            showManagerFitStrip
            tactic={tactic}
            isolateFromGameContext={isolateFromGameContext}
            showBench
            showChemLegend
            compact
            headerLabel={`${club.shortName} 최종 스쿼드`}
            onInspectPlayer={onInspectPlayer}
          />
        </div>

        {/* Right: Season Record, Leaders, Awakened Players & Honors */}
        <div className="lg:col-span-5 space-y-4">
          {/* Season Record Card */}
          <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="hud-title hud-title--gold text-sm">
                시즌 성적
              </h3>
              {seasonScore && (
                <span className="rounded-md border border-amber-400/40 bg-amber-500/12 px-2 py-0.5 text-[11px] font-black text-amber-200 tabular-nums whitespace-nowrap">
                  {seasonScore.totalScore.toLocaleString()}점 · {seasonScore.grade}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-lg border border-line bg-canvas p-3">
                <div className="text-[10.5px] text-slate-400">{leagueName}</div>
                <div className="mt-0.5 font-display text-xl font-black text-white">
                  {leagueRank ? `${leagueRank}위` : '-'}
                </div>
                {standingRow && (
                  <div className="mt-0.5 text-[11px] font-semibold text-emerald-300">
                    <span className="whitespace-nowrap">{standingRow.points}점</span>{' '}
                    <span className="whitespace-nowrap">
                      ({standingRow.won}승 {standingRow.drawn}무 {standingRow.lost}패)
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-line bg-canvas p-3">
                <div className="text-[10.5px] text-slate-400">득점 · 실점 · 득실</div>
                {standingRow ? (
                  <>
                    <div className="mt-0.5 font-display text-xl font-black text-white">
                      {standingRow.goalDifference >= 0
                        ? `+${standingRow.goalDifference}`
                        : standingRow.goalDifference}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-300">
                      {standingRow.goalsFor}득점 · {standingRow.goalsAgainst}실점
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-slate-500">-</div>
                )}
              </div>

              {cupResultLabel && (
                <div className="rounded-lg border border-line bg-canvas p-2.5">
                  <div className="text-[10px] text-slate-400">자국 컵</div>
                  <div className="mt-0.5 text-xs font-extrabold text-amber-200 truncate">
                    {cupResultLabel}
                  </div>
                </div>
              )}

              {uclResultLabel && (
                <div className="rounded-lg border border-line bg-canvas p-2.5">
                  <div className="text-[10px] text-slate-400">챔피언스리그</div>
                  <div className="mt-0.5 text-xs font-extrabold text-sky-200 truncate">
                    {uclResultLabel}
                  </div>
                </div>
              )}
            </div>

            {honors.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <Award className="w-3.5 h-3.5 text-amber-300" />
                  트로피 · 수상
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {honors.map((h) => {
                    const Icon = h.icon ? HONOR_ICON[h.icon] : null;
                    return (
                      <span
                        key={h.label}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${honorToneClass(h.tone)}`}
                      >
                        {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden />}
                        {h.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Team Leaders Card */}
          <div className="rounded-lg border border-line bg-panel p-4 space-y-2.5">
            <h3 className="hud-title text-sm">
              팀 내 최다 기록
            </h3>
            <div className="space-y-2 text-xs tabular-nums">
              {[
                (() => {
                  const tot = topScorer ? getPlayerAllStintsTotal(topScorer) : null;
                  const extra =
                    topScorer && tot && tot.goals > topScorer.goals
                      ? ` · 시즌 총 ${tot.goals}골`
                      : '';
                  return {
                    title: '득점',
                    stat: topScorer,
                    value: topScorer ? `${topScorer.goals}골` : '-',
                    sub: topScorer
                      ? `${topScorer.appearances}경기 · ${topScorer.assists}도움${extra}`
                      : '',
                    accent: 'text-emerald-300',
                  };
                })(),
                (() => {
                  const tot = topAssister ? getPlayerAllStintsTotal(topAssister) : null;
                  const extra =
                    topAssister && tot && tot.assists > topAssister.assists
                      ? ` · 시즌 총 ${tot.assists}도움`
                      : '';
                  return {
                    title: '도움',
                    stat: topAssister,
                    value: topAssister ? `${topAssister.assists}도움` : '-',
                    sub: topAssister
                      ? `${topAssister.appearances}경기 · ${topAssister.goals}골${extra}`
                      : '',
                    accent: 'text-sky-300',
                  };
                })(),
                (() => {
                  const tot = topRated ? getPlayerAllStintsTotal(topRated) : null;
                  const extra =
                    topRated && tot && tot.appearances > topRated.appearances
                      ? ` · 시즌 총 ${tot.appearances}경기`
                      : '';
                  return {
                    title: '평점',
                    stat: topRated,
                    value: topRated ? topRated.avgRating.toFixed(2) : '-',
                    sub: topRated
                      ? `${topRated.appearances}경기 · MOM ${topRated.momCount}회${extra}`
                      : '',
                    accent: 'text-amber-300',
                  };
                })(),
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-400">
                      {item.title}
                    </div>
                    {item.stat ? (
                      <button
                        type="button"
                        onClick={() => onInspectStats?.(item.stat!)}
                        className="tap-pad -my-1 truncate py-1 text-left text-xs font-extrabold text-white hover:text-emerald-300 transition-colors duration-150 cursor-pointer"
                      >
                        {item.stat.playerName}
                      </button>
                    ) : (
                      <div className="text-xs text-slate-500">-</div>
                    )}
                    {item.sub && (
                      <div className="text-[10px] text-slate-500">{item.sub}</div>
                    )}
                  </div>
                  <span
                    className={`font-display text-lg font-black shrink-0 ${item.accent}`}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Awakened Players Card */}
          <div className="rounded-lg border border-line bg-panel p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="hud-title hud-title--crimson text-sm">
                이번 시즌 각성
              </h3>
              <span className="hud-chip border-rose-500/35 bg-rose-500/12 text-rose-200">
                {awakenedList.length}명
              </span>
            </div>

            {awakenedList.length > 0 ? (
              <div className="space-y-2">
                {awakenedList.map((p) => {
                  const awk = p.awakening!;
                  const afterOvr = awk.originalOvr + awk.ovrGain;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onInspectPlayer?.(p)}
                      className="card-awakened-ember flex w-full items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 text-left transition hover:brightness-110 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-black text-white">
                            {p.name}
                          </span>
                          <span className="rounded bg-raised px-1.5 py-px text-[10px] font-bold text-slate-300">
                            {p.mainPositions[0] ?? p.position}
                          </span>
                        </div>
                        <div className="text-[10px] text-rose-200/80">
                          {awk.competition === 'ucl'
                            ? 'UCL에서 각성'
                            : awk.competition === 'cup'
                              ? '컵에서 각성'
                              : `${awk.round}R에 각성`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="text-[11px] font-bold text-slate-400 line-through">
                          {awk.originalOvr}
                        </span>
                        <span className="font-display text-base font-black text-white">
                          {afterOvr}
                        </span>
                        <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                          +{awk.ovrGain}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state py-4">스쿼드에 이번 시즌 각성한 선수가 없습니다.</div>
            )}

            {priorAwakenedList.length > 0 && (
              <div className="border-t border-line pt-2.5 space-y-1.5">
                <div className="text-[10.5px] font-bold text-slate-400">
                  이전 시즌 각성 ({priorAwakenedList.length}명)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {priorAwakenedList.map((p) => {
                    const awk = p.awakening!;
                    const afterOvr = awk.originalOvr + awk.ovrGain;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onInspectPlayer?.(p)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-rose-500/25 bg-panel px-2 py-1 text-[10.5px] font-bold text-slate-200 hover:border-rose-400/50 cursor-pointer tabular-nums"
                      >
                        <Flame className="w-3 h-3 text-rose-400 shrink-0" />
                        <span>{p.name}</span>
                        <span className="text-slate-400">
                          ({awk.originalOvr}→{afterOvr} +{awk.ovrGain}
                          {p.ovr !== afterOvr ? ` · 지금 ${p.ovr}` : ''})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {allSquadPlayers.some((p) => p.isLegend) && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-200">
              <span className="inline-flex items-center gap-1.5 font-bold whitespace-nowrap">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                소속 클래식 선수
              </span>
              <span className="font-semibold text-amber-100 truncate max-w-[60%] text-right">
                {allSquadPlayers
                  .filter((p) => p.isLegend)
                  .map((p) => `${formatPlayerRecordName(p)}(${p.ovr})`)
                  .join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
