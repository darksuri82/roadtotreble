import { ArrowRight, Flame } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculateChemistry } from '../../engine/chemistryEngine';
import { buildDynastyEpilogueChapters } from '../../engine/dynastyEpilogueEngine';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  buildTrophyCabinetFromDynastyEntry,
  computeDynastySeasonSquadDiff,
  generateDynastyChronicleStory,
} from '../../engine/trophyCabinetEngine';
import {
  reconstructSquadFromSeasonSnapshot,
} from '../../services/globalRankingService';
import { formatFormationShort } from '../../data/formations';
import type { ClubTier } from '../../types/clubBusiness';
import type {
  DynastyBestXiSlot,
  DynastyChronicleStory,
  DynastyEpilogueBetrayalFact,
  DynastyGrade,
  DynastyPlayerCareerRecord,
  DynastyScoreBreakdown,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  DynastySquadDiffReport,
  TrophyCabinetItem,
} from '../../types/dynasty';
import {
  DEFAULT_MANAGER_AVATAR,
  type FormationId,
  type ManagerAvatarConfig,
  type ManagerTraitId,
  type UserClubProfile,
} from '../../types/game';
import type { LeagueId, TacticId } from '../../types/league';
import type { CabinetThemeId, RelicId } from '../../types/mastery';
import type { Player } from '../../types/player';
import { ClubTierBadge, PreviousRuleBadge } from '../club/ClubTierBadge';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { TeamIntroBanner } from '../common/TeamStoryTab';
import { TrophyCabinetView } from '../common/TrophyCabinetView';
import {
  DynastyEpilogueModal,
  hasSeenDynastyEpilogue,
  markDynastyEpilogueSeen,
} from '../dynasty/DynastyEpilogueModal';
import {
  DynastyHallOfFameModal,
  DynastyHallOfFameView,
} from '../dynasty/DynastyHallOfFameView';
import { formatManagerTitle } from '../../utils/managerTitle';

export interface DynastyArchiveViewData {
  id: string;
  rank?: number;
  /** v12.89.0: shown on my own records */
  clubTier?: ClubTier;
  /** v12.89.0: global row set before the small-club-only rule */
  previousRule?: boolean;
  grade: DynastyGrade;
  dynastyScore: number;
  scoreBreakdown: DynastyScoreBreakdown;
  clubProfile: UserClubProfile;
  managerName: string;
  managerAvatar?: ManagerAvatarConfig | null;
  managerTraitId: ManagerTraitId | null;
  managerRating: number;
  leagueId: LeagueId;
  leagueKoreanName: string;
  formation: FormationId;
  defaultTactic: TacticId;
  totalTrophies: number;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  trebleCount: number;
  hasLeagueThreepeat: boolean;
  hasUclThreepeat: boolean;
  awakenedCount: number;
  youthAwakenedCount: number;
  seasonSnapshots: DynastySeasonSnapshot[];
  dynastyBestXi: DynastyBestXiSlot[];
  finalStarters: Player[];
  finalBench: Player[];
  dynastyStory?: DynastyChronicleStory;
  trophyCabinet?: TrophyCabinetItem[];
  /** v11.3.0: Former players' rival moves for the cinematic epilogue (optional) */
  epilogueBetrayals?: DynastyEpilogueBetrayalFact[];
  /** v12.11.0: 3시즌 전 선수 공식전 누적 기록 장부 (이탈 선수 포함) */
  dynastyPlayerLedger?: Record<string, DynastyPlayerCareerRecord>;
}

interface DynastyArchiveDetailViewProps {
  data: DynastyArchiveViewData;
  fallbackAvatar?: ManagerAvatarConfig;
  /** Optional top-right action slot (e.g. Dream Match / Global Submit buttons) */
  headerActions?: React.ReactNode;
  /** Default active sub-tab */
  defaultTab?: 'story' | 'trophies' | 'seasons';
  /** v12.11.0: Default top view mode */
  defaultViewMode?: 'hall_of_fame' | 'archive';
  /** v11.3.0: Auto-play the dynasty epilogue once (Season 3 final summary) */
  autoOpenEpilogue?: boolean;
  /** v14.0: the owner's cabinet look and relics; left out for a global ranking row (another player) */
  cabinetTheme?: CabinetThemeId;
  relics?: readonly RelicId[];
}

function resolveSafeAvatar(
  avatar: ManagerAvatarConfig | null | undefined,
  fallback?: ManagerAvatarConfig,
): ManagerAvatarConfig {
  if (avatar && avatar.skinTone && avatar.hairStyle && avatar.outfit) {
    return avatar;
  }
  return fallback ?? DEFAULT_MANAGER_AVATAR;
}

/** Saved bonus lines read "3연패", which in Korean also means three losses in a row. */
function formatBonusDetail(detail: string): string {
  return detail.replace(/(\d)연패/, '$1년 연속 우승');
}

function SquadDiffPanel({ diff }: { diff: DynastySquadDiffReport }) {
  const hasAny =
    diff.retired.length > 0 ||
    diff.joined.length > 0 ||
    diff.youthPromoted.length > 0 ||
    diff.departed.length > 0 ||
    diff.improved.length > 0 ||
    diff.declined.length > 0;

  if (!hasAny) {
    return (
      <div className="empty-state py-4">
        시즌 {diff.fromSeason}에서 시즌 {diff.toSeason} 사이 선수단은 거의 그대로입니다.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="hud-title inline-flex items-center gap-1.5 text-xs">
          시즌 {diff.fromSeason} <ArrowRight className="w-3 h-3 text-slate-500" /> 시즌{' '}
          {diff.toSeason} 선수단 변화
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        {diff.joined.length > 0 && (
          <div className="rounded-md bg-emerald-500/8 p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-emerald-300">
              영입 ({diff.joined.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.joined.map((p) => (
                <span
                  key={`j-${p.playerId}`}
                  className="rounded border border-emerald-500/30 bg-canvas px-1.5 py-0.5 font-bold text-emerald-100 tabular-nums"
                >
                  {p.playerName} ({p.position} {p.newOvr})
                </span>
              ))}
            </div>
          </div>
        )}

        {diff.youthPromoted.length > 0 && (
          <div className="rounded-md bg-teal-500/8 p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-teal-300">
              유스 승격 ({diff.youthPromoted.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.youthPromoted.map((p) => (
                <span
                  key={`y-${p.playerId}`}
                  className="rounded border border-teal-400/35 bg-canvas px-1.5 py-0.5 font-bold text-teal-100 tabular-nums"
                >
                  {p.playerName} ({p.position} {p.newOvr})
                </span>
              ))}
            </div>
          </div>
        )}

        {diff.retired.length > 0 && (
          <div className="rounded-md bg-panel p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-slate-300">
              은퇴 ({diff.retired.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.retired.map((p) => (
                <span
                  key={`r-${p.playerId}`}
                  className="rounded border border-line bg-canvas px-1.5 py-0.5 font-bold text-slate-300 tabular-nums"
                >
                  {p.playerName} ({p.position} {p.oldOvr})
                </span>
              ))}
            </div>
          </div>
        )}

        {diff.departed.length > 0 && (
          <div className="rounded-md bg-rose-500/8 p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-rose-300">
              떠난 선수 ({diff.departed.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.departed.map((p) => (
                <span
                  key={`d-${p.playerId}`}
                  className="rounded border border-rose-500/30 bg-canvas px-1.5 py-0.5 font-bold text-rose-100 tabular-nums"
                >
                  {p.playerName} ({p.position} {p.oldOvr})
                </span>
              ))}
            </div>
          </div>
        )}

        {diff.improved.length > 0 && (
          <div className="rounded-md bg-sky-500/8 p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-sky-300">
              성장·각성 ({diff.improved.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.improved.map((p) => (
                <span
                  key={`up-${p.playerId}`}
                  className={`rounded border px-1.5 py-0.5 font-bold tabular-nums ${
                    p.awakened
                      ? 'border-rose-400/50 bg-rose-500/18 text-rose-100'
                      : 'border-sky-500/30 bg-panel text-sky-100'
                  }`}
                >
                  {p.awakened ? '각성 ' : ''}
                  {p.playerName} {p.oldOvr}→{p.newOvr} (+{p.ovrDelta})
                </span>
              ))}
            </div>
          </div>
        )}

        {diff.declined.length > 0 && (
          <div className="rounded-md bg-amber-500/8 p-2.5 space-y-1">
            <div className="text-[10.5px] font-extrabold text-amber-300">
              기량 하락 ({diff.declined.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {diff.declined.map((p) => (
                <span
                  key={`dn-${p.playerId}`}
                  className="rounded border border-amber-500/30 bg-canvas px-1.5 py-0.5 font-bold text-amber-100 tabular-nums"
                >
                  {p.playerName} {p.oldOvr}→{p.newOvr} ({p.ovrDelta})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function DynastyArchiveDetailView({
  data,
  fallbackAvatar,
  headerActions,
  defaultTab = 'story',
  defaultViewMode = 'hall_of_fame',
  autoOpenEpilogue = false,
  cabinetTheme,
  relics,
}: DynastyArchiveDetailViewProps) {
  const [viewMode, setViewMode] = useState<'hall_of_fame' | 'archive'>(defaultViewMode);
  const [hofModalOpen, setHofModalOpen] = useState(false);
  const [subTab, setSubTab] = useState<'story' | 'trophies' | 'seasons'>(defaultTab);
  const [selectedSeasonNum, setSelectedSeasonNum] = useState<DynastySeasonNumber>(3);
  const [epilogueOpen, setEpilogueOpen] = useState(false);
  const [epilogueSeenAtMount] = useState(() => hasSeenDynastyEpilogue(data.id));
  const [epilogueAutoDone, setEpilogueAutoDone] = useState(false);

  const safeAvatar = resolveSafeAvatar(data.managerAvatar, fallbackAvatar);

  const trophyItems = useMemo<TrophyCabinetItem[]>(() => {
    if (data.trophyCabinet && data.trophyCabinet.length > 0) {
      return data.trophyCabinet;
    }
    return buildTrophyCabinetFromDynastyEntry({
      trophyCabinet: data.trophyCabinet,
      seasonSnapshots: data.seasonSnapshots,
      userClub: data.clubProfile,
    });
  }, [data]);

  const hofProps = useMemo(
    () => ({
      id: data.id,
    clubTier: data.clubTier,
    previousRule: data.previousRule,
      rank: data.rank,
      grade: data.grade,
      dynastyScore: data.dynastyScore,
      clubProfile: data.clubProfile,
      managerName: data.managerName,
      managerAvatar: safeAvatar,
      managerTraitId: data.managerTraitId,
      leagueId: data.leagueId,
      leagueKoreanName: data.leagueKoreanName,
      formation: data.formation,
      totalTrophies: data.totalTrophies,
      leagueTitles: data.leagueTitles,
      cupTitles: data.cupTitles,
      uclTitles: data.uclTitles,
      trebleCount: data.trebleCount,
      hasLeagueThreepeat: data.hasLeagueThreepeat,
      hasUclThreepeat: data.hasUclThreepeat,
      seasonSnapshots: data.seasonSnapshots,
      dynastyBestXi: data.dynastyBestXi,
      finalStarters: data.finalStarters,
      finalBench: data.finalBench,
      dynastyPlayerLedger: data.dynastyPlayerLedger,
      trophyCabinet: trophyItems,
    }),
    [data, safeAvatar, trophyItems],
  );

  const story = useMemo<DynastyChronicleStory>(() => {
    if (data.dynastyStory && data.dynastyStory.intro) {
      return data.dynastyStory;
    }
    const topXi = data.dynastyBestXi[0]?.stats;
    return generateDynastyChronicleStory({
      clubName: data.clubProfile.name,
      managerName: data.managerName,
      leagueKoreanName: data.leagueKoreanName,
      snapshots: data.seasonSnapshots,
      totalTrophies: data.totalTrophies,
      leagueTitles: data.leagueTitles,
      cupTitles: data.cupTitles,
      uclTitles: data.uclTitles,
      trebleCount: data.trebleCount,
      hasLeagueThreepeat: data.hasLeagueThreepeat,
      hasUclThreepeat: data.hasUclThreepeat,
      awakenedCount: data.awakenedCount,
      youthAwakenedCount: data.youthAwakenedCount,
      franchiseStarName: topXi?.playerName,
      franchiseStarSummary: topXi
        ? `${topXi.seasonsPlayed}시즌 ${topXi.appearances}경기`
        : undefined,
      seedKey: data.id,
    });
  }, [data]);

  const epilogueChapters = useMemo(
    () =>
      buildDynastyEpilogueChapters({
        id: data.id,
        clubName: data.clubProfile.name,
        managerName: data.managerName,
        leagueId: data.leagueId,
        leagueKoreanName: data.leagueKoreanName,
        seasonSnapshots: data.seasonSnapshots,
        totalTrophies: data.totalTrophies,
        leagueTitles: data.leagueTitles,
        cupTitles: data.cupTitles,
        uclTitles: data.uclTitles,
        trebleCount: data.trebleCount,
        hasLeagueThreepeat: data.hasLeagueThreepeat,
        hasUclThreepeat: data.hasUclThreepeat,
        trophyCabinet: trophyItems,
        dynastyBestXi: data.dynastyBestXi,
        finalStarters: data.finalStarters,
        finalBench: data.finalBench,
        betrayals: data.epilogueBetrayals,
        grade: data.grade,
        ledger: data.dynastyPlayerLedger,
        clubTier: data.clubTier,
      }),
    [data, trophyItems],
  );
  const canShowEpilogue = epilogueChapters.length >= 3;
  const showEpilogue =
    canShowEpilogue &&
    (epilogueOpen || (autoOpenEpilogue && !epilogueSeenAtMount && !epilogueAutoDone));
  const closeEpilogue = () => {
    setEpilogueOpen(false);
    setEpilogueAutoDone(true);
    markDynastyEpilogueSeen(data.id);
  };

  const cupName = data.seasonSnapshots[0]?.cupName ?? '자국 컵';

  const activeSnap =
    data.seasonSnapshots.find((s) => s.seasonNumber === selectedSeasonNum) ??
    data.seasonSnapshots[data.seasonSnapshots.length - 1];
  const prevSnap =
    selectedSeasonNum > 1
      ? data.seasonSnapshots.find((s) => s.seasonNumber === selectedSeasonNum - 1)
      : undefined;

  const seasonSquadBundle = useMemo(() => {
    const reconstructed = reconstructSquadFromSeasonSnapshot(
      activeSnap,
      data.leagueId,
      data.clubProfile.name,
    );
    if (reconstructed) {
      const form = activeSnap?.formation ?? data.formation;
      const tac = activeSnap?.defaultTactic ?? data.defaultTactic;
      const coachId = activeSnap?.staffCoachId ?? null;
      const chem = calculateChemistry(
        form,
        reconstructed.starters,
        tac,
        data.managerTraitId,
        data.managerRating,
        { userClubName: data.clubProfile.name, staffCoachId: coachId },
      );
      return {
        starters: reconstructed.starters,
        bench: reconstructed.bench,
        formation: form,
        tactic: tac,
        staffCoachId: coachId,
        chemistry: chem,
        isExactSnapshot: true,
      };
    }

    // Safe fallback for legacy v11.0.0 entries (only Season 3 final squad saved)
    if (selectedSeasonNum === 3) {
      const chem = calculateChemistry(
        data.formation,
        data.finalStarters,
        data.defaultTactic,
        data.managerTraitId,
        data.managerRating,
        { userClubName: data.clubProfile.name },
      );
      return {
        starters: data.finalStarters,
        bench: data.finalBench,
        formation: data.formation,
        tactic: data.defaultTactic,
        staffCoachId: null,
        chemistry: chem,
        isExactSnapshot: true,
      };
    }
    return null;
  }, [activeSnap, selectedSeasonNum, data]);

  const seasonDiff = useMemo(
    () => computeDynastySeasonSquadDiff(prevSnap, activeSnap),
    [prevSnap, activeSnap],
  );

  return (
    <>
    <div className="space-y-4 break-keep">
      {/* ═══ TOP MODE SWITCHER (Hall of Fame vs Archive) ═══ */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('hall_of_fame')}
            className={`inline-flex min-h-9 items-center rounded-md border px-2.5 py-1 text-[11px] sm:text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              viewMode === 'hall_of_fame'
                ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                : 'border-line bg-canvas text-slate-400 hover:text-white'
            }`}
          >
            왕조 명예의 전당
          </button>
          <button
            type="button"
            onClick={() => setViewMode('archive')}
            className={`inline-flex min-h-9 items-center rounded-md border px-2.5 py-1 text-[11px] sm:text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              viewMode === 'archive'
                ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                : 'border-line bg-canvas text-slate-400 hover:text-white'
            }`}
          >
            연대기 · 트로피함 · 명단
          </button>
        </div>

        {canShowEpilogue && (
          <button
            type="button"
            onClick={() => setEpilogueOpen(true)}
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs whitespace-nowrap"
          >
            에필로그 다시 보기
          </button>
        )}
      </div>

      {viewMode === 'hall_of_fame' ? (
        <DynastyHallOfFameView
          {...hofProps}
          headerActions={headerActions}
          onExpandModal={() => setHofModalOpen(true)}
        />
      ) : (
        <>
      {/* ═══ PRESTIGE DYNASTY HEADER (Avatar + Jersey + Score) ═══ */}
      <div className="rounded-lg border border-amber-400/30 bg-panel p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-md bg-raised">
                <PixelManagerAvatar
                  avatar={safeAvatar}
                  clubPrimaryColor={data.clubProfile.primaryColor}
                  clubSecondaryColor={data.clubProfile.secondaryColor}
                  size={40}
                />
              </div>
              <JerseySvg
                primaryColor={data.clubProfile.primaryColor}
                secondaryColor={data.clubProfile.secondaryColor}
                pattern={data.clubProfile.pattern}
                label={data.clubProfile.shortName}
                size={42}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-amber-400 px-1.5 py-px text-[10px] font-black text-slate-950 tabular-nums whitespace-nowrap">
                  {data.rank ? `${data.rank}위 · ` : ''}
                  {data.grade}
                </span>
                <span className="text-sm sm:text-base font-black text-white truncate">
                  {data.clubProfile.name}
                </span>
                {data.clubTier && <ClubTierBadge tier={data.clubTier} />}
                {data.previousRule && <PreviousRuleBadge />}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {formatManagerTitle(data.managerName)} · {data.leagueKoreanName} ·{' '}
                <strong className="text-amber-300">트로피 {data.totalTrophies}개</strong> · 각성{' '}
                {data.awakenedCount}명
              </div>
              {(data.hasLeagueThreepeat || data.hasUclThreepeat) && (
                <div className="mt-0.5 text-[11px] font-bold text-emerald-300">
                  {[
                    data.hasLeagueThreepeat ? '리그 3년 연속 우승' : '',
                    data.hasUclThreepeat ? 'UCL 3년 연속 우승' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            <div className="text-right tabular-nums">
              <div className="text-[10px] font-bold text-amber-300/80">
                왕조 점수
              </div>
              <div className="font-display text-2xl font-black text-amber-300 leading-none">
                {data.dynastyScore.toLocaleString()}
                <span className="ml-0.5 text-xs font-bold">점</span>
              </div>
            </div>
            {headerActions}
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="-mx-4 -mb-4 flex items-center gap-4 overflow-x-auto border-t border-line px-4">
          <button
            type="button"
            onClick={() => setSubTab('story')}
            className={`inline-flex min-h-[40px] items-center border-b-2 px-1 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'story'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>왕조 스토리</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('trophies')}
            className={`inline-flex min-h-[40px] items-center border-b-2 px-1 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'trophies'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>트로피함 ({trophyItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('seasons')}
            className={`inline-flex min-h-[40px] items-center border-b-2 px-1 text-[11px] sm:text-xs font-extrabold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              subTab === 'seasons'
                ? 'border-emerald-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>시즌별 명단</span>
          </button>
        </div>
      </div>

      {/* ═══ TAB 1: DYNASTY INTRO · 3-YEAR STORY · BEST XI ═══ */}
      {subTab === 'story' && (
        <div className="space-y-4">
          <TeamIntroBanner intro={story.intro} />

          {/* 3-Season Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {data.seasonSnapshots.map((sn) => (
              <button
                key={sn.seasonNumber}
                type="button"
                onClick={() => {
                  setSelectedSeasonNum(sn.seasonNumber);
                  setSubTab('seasons');
                }}
                className="rounded-lg border border-line bg-canvas hover:border-emerald-400/45 hover:bg-raised p-3 text-left text-xs space-y-1 transition-colors duration-150 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-300">
                    시즌 {sn.seasonNumber}
                  </span>
                  <span className="font-bold text-white tabular-nums">
                    {sn.seasonScore.totalScore.toLocaleString()}점
                  </span>
                </div>
                <div className="font-bold text-slate-200">
                  리그 {sn.finalLeagueRank}위 ({sn.leaguePoints}점) · 컵 {sn.cupResultLabel} · UCL {sn.uclResultLabel}
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>
                    선발 OVR {sn.teamAvgOvr.toFixed(1)} · 각성 {sn.awakenedCountThisSeason}명
                  </span>
                  <span className="text-emerald-300 font-bold whitespace-nowrap">명단 보기 →</span>
                </div>
              </button>
            ))}
          </div>

          {/* Continuity Bonus Chips */}
          {data.scoreBreakdown.bonusDetails.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {data.scoreBreakdown.bonusDetails.map((b) => (
                <span
                  key={b}
                  className="rounded-md border border-amber-400/30 bg-amber-500/[0.07] px-2 py-0.5 text-[11px] font-bold text-amber-200"
                >
                  {formatBonusDetail(b)}
                </span>
              ))}
            </div>
          )}

          {/* 3-Year Chronological Dynasty Story Timeline */}
          <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
            <div className="hud-title hud-title--gold text-xs">
              3년의 기록
            </div>
            <div className="space-y-2.5">
              {story.chapters.map((ch, idx) => (
                <div
                  key={`dch-${idx}-${ch.period}`}
                  className="rounded-md bg-canvas p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {ch.period && (
                        <span className="rounded bg-amber-400/20 border border-amber-400/40 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
                          {ch.period}
                        </span>
                      )}
                      <span className="rounded bg-raised px-1.5 py-px text-[10px] font-bold text-slate-300 whitespace-nowrap">
                        {ch.tag}
                      </span>
                    </div>
                    {ch.metric && (
                      <span className="font-mono text-[10.5px] font-bold text-emerald-300 tabular-nums">
                        {ch.metric.replace(/ PTS$/, '점')}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-[13px] font-extrabold text-white">
                    {ch.title}
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    {ch.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 3-Season Cumulative Best XI */}
          {data.dynastyBestXi.length > 0 && (
            <div className="rounded-lg border border-line bg-panel p-4 space-y-2.5">
              <div className="hud-title hud-title--gold text-xs">
                3시즌 베스트 11
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                {data.dynastyBestXi.map((slot) => (
                  <div
                    key={`dxi-${slot.slotIndex}-${slot.stats.playerId}`}
                    className="flex items-center justify-between rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        <span className="text-amber-300 mr-1">{slot.slotLabel}</span>
                        {slot.stats.playerName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {slot.stats.seasonsPlayed}시즌 · {slot.stats.appearances}경기 ·{' '}
                        {slot.stats.position === 'GK' || slot.stats.position === 'DF'
                          ? `무실점 ${slot.stats.cleanSheets}`
                          : `${slot.stats.goals}골 ${slot.stats.assists}도움`}
                      </div>
                    </div>
                    <span className="font-display text-sm font-black text-emerald-300 tabular-nums shrink-0">
                      {slot.stats.avgRating.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 2: PIXEL TROPHY CABINET ═══ */}
      {subTab === 'trophies' && (
        <TrophyCabinetView
          clubName={data.clubProfile.name}
          leagueId={data.leagueId}
          cupName={cupName}
          items={trophyItems}
          currentSeasonNumber={3}
          theme={cabinetTheme}
          relics={relics}
        />
      )}

      {/* ═══ TAB 3: SEASON-BY-SEASON (S1 | S2 | S3) FROZEN PITCH + SQUAD DIFF ═══ */}
      {subTab === 'seasons' && (
        <div className="space-y-3.5">
          {/* Season 1 | 2 | 3 Selector Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 gap-0.5">
              {([1, 2, 3] as DynastySeasonNumber[]).map((sn) => {
                const snap = data.seasonSnapshots.find((s) => s.seasonNumber === sn);
                const active = selectedSeasonNum === sn;
                return (
                  <button
                    key={sn}
                    type="button"
                    onClick={() => setSelectedSeasonNum(sn)}
                    className={`min-h-9 rounded-md px-3 py-1 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    시즌 {sn}
                    {snap?.isLeagueChampion ? ' 우승' : ''}
                  </button>
                );
              })}
            </div>

            {activeSnap && (
              <div className="text-[11px] text-slate-300 font-semibold tabular-nums">
                리그 {activeSnap.finalLeagueRank}위 ({activeSnap.leaguePoints}점) · 컵{' '}
                {activeSnap.cupResultLabel} · UCL {activeSnap.uclResultLabel}
              </div>
            )}
          </div>

          {/* Squad Diff Report (S1 -> S2 or S2 -> S3) */}
          {selectedSeasonNum > 1 && seasonDiff && (
            <SquadDiffPanel diff={seasonDiff} />
          )}

          {/* Frozen Season-End PitchBoard */}
          {seasonSquadBundle && activeSnap ? (
            <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-white">
                    시즌 {activeSnap.seasonNumber} 마지막 명단
                  </span>
                  <span className="hud-chip text-emerald-300">
                    {formatFormationShort(seasonSquadBundle.formation)} ·{' '}
                    {TACTICS[seasonSquadBundle.tactic]?.shortName ?? seasonSquadBundle.tactic}
                  </span>
                  {seasonSquadBundle.staffCoachId && (
                    <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200">
                      코치 {getStaffCoachById(seasonSquadBundle.staffCoachId)?.name}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                  <span>선발 OVR {activeSnap.teamAvgOvr.toFixed(1)}</span>
                  <span>·</span>
                  <span>케미 {activeSnap.chemistry}</span>
                  {activeSnap.awakenedCountThisSeason > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-orange-300 font-bold whitespace-nowrap">
                      <Flame className="w-3 h-3" /> 각성 {activeSnap.awakenedCountThisSeason}명
                    </span>
                  )}
                </div>
              </div>

              <PitchBoard
                formation={seasonSquadBundle.formation}
                starters={seasonSquadBundle.starters}
                bench={seasonSquadBundle.bench}
                chemistry={seasonSquadBundle.chemistry}
                managerTraitId={data.managerTraitId}
                staffCoachId={seasonSquadBundle.staffCoachId}
                tactic={seasonSquadBundle.tactic}
                slotExtraMeta={(_area, _idx, player) =>
                  typeof player.age === 'number' ? (
                    <span className="font-bold text-slate-400">
                      {player.age}세
                    </span>
                  ) : null
                }
              />
            </div>
          ) : (
            <div className="empty-state">
              <div className="font-bold text-slate-200">
                예전 버전에서 저장한 왕조입니다
              </div>
              <div>
                시즌 {selectedSeasonNum} 명단은 남아 있지 않습니다. 시즌 3 명단은 볼 수 있습니다.
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>

      {showEpilogue && (
        <DynastyEpilogueModal
          onClose={closeEpilogue}
          chapters={epilogueChapters}
          clubName={data.clubProfile.name}
          managerAvatar={safeAvatar}
          clubPrimaryColor={data.clubProfile.primaryColor}
          clubSecondaryColor={data.clubProfile.secondaryColor}
        />
      )}

      {hofModalOpen && (
        <DynastyHallOfFameModal
          {...hofProps}
          headerActions={headerActions}
          onClose={() => setHofModalOpen(false)}
        />
      )}
    </>
  );
}
