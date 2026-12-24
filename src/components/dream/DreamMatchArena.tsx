import {
  ArrowLeft,
  ArrowRight,
  Dices,
  FastForward,
  Globe,
  Play,
  RotateCcw,
  Swords,
  Wand2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BENCH_SLOTS, FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import {
  buildHistoricalClubForMatch,
  ERA_BEST_XI_DREAM_TEAMS,
  getHistoricalTeamById,
  HISTORICAL_BENCHMARK_TEAMS,
} from '../../data/historicalTeams';
import {
  MANAGER_TRAIT_LIST,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { getPrimarySubPosition } from '../../engine/attributeEngine';
import { calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import { LEAGUES } from '../../engine/dataLoader';
import {
  DEFAULT_ROULETTE_LEGEND_RATE,
  spinClubRoulette,
} from '../../engine/draftEngine';
import {
  HOF_AUTO_INDUCTION_MIN_SCORE,
  reconstructHallOfFameSquad,
} from '../../engine/legacyEngine';
import {
  optimizeBestLineup,
  optimizeCurrentStartersForFormation,
  remapStartersForFormation,
} from '../../engine/lineupOptimizer';
import { reconcileMatchCreditRatings } from '../../engine/matchEventList';
import {
  resimulateRemainingExtraTime,
  resimulateRemainingFirstHalf,
  resimulateRemainingSecondHalf,
  simulateExtraTimeAndPenalties,
  simulateExtraTimeFirstHalf,
  settleExtraTimeAfterPlay,
  simulateExtraTimeSecondHalfAndPenalties,
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../../engine/matchEngine';
import {
  appendTacticSegment,
  appendTouchlineSegment,
  captureLineupStaminaSnapshot,
  MAX_MATCH_SUBS,
} from '../../engine/staminaEngine';
import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import { resolveTeamStyleStaminaMultFor } from '../../engine/teamStyleEngine';
import {
  adaptDynastyRankingToDreamOpponent,
  buildGlobalClubForMatch,
  buildSquadSnapshotFromHofEntry,
} from '../../services/globalRankingService';
import { readCareerSaveSummary, useGame } from '../../store/GameContext';
import { InfoHelpButton } from '../common/InfoHelpButton';
import type {
  DraftState,
  FormationId,
  ManagerRouletteState,
  ManagerTraitId,
  PlayerSlotSynergy,
  UserClubProfile,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR, DEFAULT_MANAGER_NAME } from '../../types/game';
import type {
  Club,
  Fixture,
  LeagueId,
  LiveHalftimeState,
  LiveSubRecord,
  LiveTouchlineDirectives,
  LiveTouchlineSegment,
  MatchResult,
  TacticId,
} from '../../types/league';
import type { HallOfFameEntry, HistoricalTeamEntry } from '../../types/legacy';
import type { Player, SubPosition } from '../../types/player';
import { createDefaultPlayerTacticsConfig } from '../../types/tactics';
import { JerseySvg } from '../common/JerseySvg';
import { MatchDetailModal } from '../common/MatchDetailModal';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { RouletteReelsView } from '../draft/RouletteReelsView';
import { findCareerWithSquad } from './careerSquad';
import { countDreamDraftPlayers, loadDreamDraft, storeDreamDraft } from './dreamDraftSave';
import type { DreamDraftProgress } from './dreamDraftSave';
import {
  dreamOpponentPlanNow,
  dreamOpponentRolePlan,
  dreamOrderContext,
  readDreamOrders,
  useDreamOrders,
} from './dreamOrders';
import { DreamModeTabs } from '../tourney/DreamModeTabs';
import { applyLiveHalfToHalftime, livePeriodMetricsOf } from '../../engine/liveResolveMerge';
import { createMatchRng } from '../../engine/matchSeed';
import type { PlayerTacticsEdit } from '../../engine/mpTacticsSync';
import { LiveMatchBroadcast } from '../league/LiveMatchBroadcast';
import type { LiveMatchBroadcastOverride } from '../league/LiveMatchBroadcast';
import { MatchDayTacticsRoom } from '../league/MatchDayTacticsRoom';
import { MatchReportPanel } from '../league/MatchReportPanel';
import { josa } from '../../utils/josa';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';

type DreamStage =
  | 'select_opponent'
  | 'select_challenger'
  | 'draft_setup'
  | 'draft'
  | 'tactics_room'
  | 'result';

const DREAM_CLUB_NAME = '드림 챌린저스';
const DRAFTED_TEAM_LABEL = '새로 뽑은 팀';
const NOTHING_SET = createDefaultPlayerTacticsConfig();

/** Who came on for extra time, at its break or half-way through. */
const extraTimeSubIdsOf = (halftime: LiveHalftimeState): string[] =>
  (halftime.liveSubs ?? []).filter((r) => r.minute >= 90).map((r) => r.inPlayerId);

function createEmptyDraft(): DraftState {
  return {
    currentSlotType: 'starter',
    currentSlotIndex: 0,
    hasSpun: false,
    reels: [],
    completed: false,
  };
}

export function DreamMatchArena() {
  const {
    state,
    legacyState,
    dreamMatchInitialOpponentId,
    dreamMatchGlobalOpponent,
    openLegacyModal,
    closeDreamMatch,
    recordDreamMatchOutcome,
    resumeCareerSave,
  } = useGame();

  const initialOpponent = dreamMatchInitialOpponentId
    ? getHistoricalTeamById(dreamMatchInitialOpponentId)
    : null;

  const [useGlobalOpponent, setUseGlobalOpponent] = useState<boolean>(
    Boolean(dreamMatchGlobalOpponent),
  );
  const [stage, setStage] = useState<DreamStage>(
    dreamMatchGlobalOpponent || initialOpponent
      ? 'select_challenger'
      : 'select_opponent',
  );
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>(
    initialOpponent?.id ?? HISTORICAL_BENCHMARK_TEAMS[0].id,
  );
  const [selectedSelfOpponent, setSelectedSelfOpponent] =
    useState<import('../../types/legacy').GlobalHofRankingEntry | null>(null);
  const [opponentCategory, setOpponentCategory] = useState<
    'historical' | 'era_xi' | 'my_hof'
  >(() =>
    initialOpponent &&
    ERA_BEST_XI_DREAM_TEAMS.some((t) => t.id === initialOpponent.id)
      ? 'era_xi'
      : 'historical',
  );
  const [knockoutRules, setKnockoutRules] = useState<boolean>(true);
  const [challengerSourceLabel, setChallengerSourceLabel] =
    useState<string>(DRAFTED_TEAM_LABEL);

  // Challenger team state (completely isolated from regular season state)
  const [userClub, setUserClub] = useState<UserClubProfile>(() => ({
    name: state.userClub.name || DREAM_CLUB_NAME,
    shortName: state.userClub.shortName || 'DRM',
    primaryColor: state.userClub.primaryColor || '#10b981',
    secondaryColor: state.userClub.secondaryColor || '#f8fafc',
    pattern: state.userClub.pattern || 'solid',
  }));
  const [manager, setManager] = useState<ManagerRouletteState>(() => ({
    name: state.manager.name || DEFAULT_MANAGER_NAME,
    avatar: state.manager.avatar ?? DEFAULT_MANAGER_AVATAR,
    traitId: state.manager.traitId ?? 'big_game_hunter',
    rerollsRemaining: 0,
    hasSpun: true,
  }));
  const [formation, setFormation] = useState<FormationId>(state.formation || '4-3-3');
  const [defaultTactic, setDefaultTactic] = useState<TacticId>(
    state.defaultTactic || 'balanced',
  );
  const [activeTactic, setActiveTactic] = useState<TacticId>(
    state.defaultTactic || 'balanced',
  );
  const [draftLeaguePool, setDraftLeaguePool] = useState<LeagueId[]>([
    'epl',
    'laliga',
    'seriea',
    'bundesliga',
    'ligue1',
  ]);
  const [starters, setStarters] = useState<(Player | null)[]>(
    Array.from({ length: 11 }, () => null),
  );
  const [bench, setBench] = useState<(Player | null)[]>(
    Array.from({ length: 5 }, () => null),
  );
  const [draft, setDraft] = useState<DraftState>(createEmptyDraft);
  // v14.2 roles, core axis, takers and style: they belong to the team that plays
  const {
    orders,
    latest: latestOrders,
    takeTeam,
    takeDraft,
    fit: fitOrders,
    edit: editOrders,
    setStyleAxis,
    resetStyle,
  } = useDreamOrders();
  const [previewCandidate, setPreviewCandidate] = useState<Player | null>(null);
  const [draftSelectedSlot, setDraftSelectedSlot] = useState<SlotRef | null>(null);

  // Live broadcast & match result state
  const [liveHalftime, setLiveHalftime] = useState<LiveHalftimeState | null>(null);
  // v12.86 the half the pitch just played (an instant finish commits it in the same click)
  const liveAppliedRef = useRef<{ base: LiveHalftimeState; next: LiveHalftimeState } | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [detailMatch, setDetailMatch] = useState<MatchResult | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
    slotSynergy?: PlayerSlotSynergy | null;
    managerTraitId?: ManagerTraitId | null;
    managerRating?: number;
  } | null>(null);
  const [legacyFallbackNotice, setLegacyFallbackNotice] = useState<boolean>(false);

  // Backup pre-match lineup so after match ends, starting XI is restored cleanly for rematch
  const preMatchLineupRef = useRef<{
    starters: (Player | null)[];
    bench: (Player | null)[];
    formation: FormationId;
  } | null>(null);

  const selectedHistoricalOpponent: HistoricalTeamEntry = useMemo(
    () =>
      getHistoricalTeamById(selectedOpponentId) ?? HISTORICAL_BENCHMARK_TEAMS[0],
    [selectedOpponentId],
  );

  const selfHofOpponents = useMemo(() => {
    const list: import('../../types/legacy').GlobalHofRankingEntry[] = [];
    for (const d of legacyState.dynastyArchive ?? []) {
      const asGlobal: import('../../types/dynasty').GlobalDynastyRankingEntry = {
        id: `self-dyn-${d.dynastyRunId}`,
        dynastyRunId: d.dynastyRunId,
        ruleEra: d.ruleEra,
        rankingWeekStart: 'local',
        rank: 1,
        dynastyScore: d.dynastyScore.totalScore,
        grade: d.dynastyScore.grade,
        clubName: d.userClub.name,
        managerName: d.managerName,
        leagueId: d.leagueId,
        leagueKoreanName: d.leagueKoreanName,
        totalTrophies: d.totalTrophies,
        leagueTitles: d.leagueTitles,
        cupTitles: d.cupTitles,
        uclTitles: d.uclTitles,
        trebleCount: d.trebleCount,
        hasLeagueThreepeat: d.hasLeagueThreepeat,
        hasUclThreepeat: d.hasUclThreepeat,
        awakenedCount: d.awakenedCount,
        youthAwakenedCount: d.youthAwakenedCount,
        formation: d.formation,
        defaultTactic: d.defaultTactic,
        managerTraitId: d.managerTraitId,
        managerRating: d.managerRating,
        teamAvgOvr: d.finalTeamAvgOvr,
        chemistry: d.finalChemistry,
        clubProfile: d.userClub,
        managerAvatar: d.managerAvatar,
        seasonSummaries: d.seasonSnapshots,
        dynastyBestXi: d.dynastyBestXi,
        scoreBreakdown: d.dynastyScore,
        finalSquadSnapshot: {
          ruleEra: d.ruleEra,
          fullFiveLeaguePool: d.fullFiveLeaguePool,
          starters: d.finalStarters.map((p) => ({
            id: p.id,
            name: p.name,
            ovr: p.ovr,
            position: p.position,
            mainPositions: [...p.mainPositions],
            isLegend: p.isLegend,
            ...(p.classicEra ? { classicEra: p.classicEra } : {}),
            ...(p.awakening ? { awakening: p.awakening } : {}),
          })),
          bench: d.finalBench.map((p) => ({
            id: p.id,
            name: p.name,
            ovr: p.ovr,
            position: p.position,
            mainPositions: [...p.mainPositions],
            isLegend: p.isLegend,
            ...(p.classicEra ? { classicEra: p.classicEra } : {}),
            ...(p.awakening ? { awakening: p.awakening } : {}),
          })),
        },
        achievedAt: d.completedAt,
      };
      list.push(adaptDynastyRankingToDreamOpponent(asGlobal));
    }
    for (const h of legacyState.hallOfFame) {
      const snap = buildSquadSnapshotFromHofEntry(h);
      list.push({
        id: `self-hof-${h.id}`,
        runId: h.runId ?? h.id,
        ruleEra: h.ruleEra,
        boardSource: 'daily',
        rank: 1,
        seasonScore: h.seasonScore.totalScore,
        grade: h.seasonScore.grade,
        clubName: h.userClub.name,
        managerName: h.managerName ?? DEFAULT_MANAGER_NAME,
        leagueId: h.leagueId,
        leagueKoreanName: h.leagueKoreanName,
        finalLeagueRank: h.finalLeagueRank,
        leaguePoints: h.leaguePoints,
        leagueTotalRounds: h.leagueTotalRounds,
        leagueRecord: h.leagueRecord,
        cupName: h.cupName,
        cupResultLabel: h.cupResultLabel,
        cupWon: h.cupWon,
        uclResultLabel: h.uclResultLabel,
        uclWon: h.uclWon,
        isLeagueChampion: h.isLeagueChampion,
        isTreble: h.isTreble,
        trophies: h.trophies,
        formation: h.formation,
        defaultTactic: h.defaultTactic,
        managerTraitId: h.managerTraitId,
        managerRating: h.managerRating ?? 88,
        teamAvgOvr: h.teamAvgOvr,
        chemistry: h.chemistry,
        avgSynergyOvrBonus: h.avgSynergyOvrBonus ?? 0,
        managerSynergyCount: h.managerSynergyCount ?? 0,
        topScorerSummary: h.topScorerSummary,
        clubProfile: h.userClub,
        managerAvatar: h.managerAvatar ?? DEFAULT_MANAGER_AVATAR,
        scoreBreakdown: h.seasonScore,
        squadSnapshot: snap,
        achievedAt: h.completedAt,
      });
    }
    return list;
  }, [legacyState.hallOfFame, legacyState.dynastyArchive]);

  const activeGlobalOpponent =
    selectedSelfOpponent ?? (useGlobalOpponent ? dreamMatchGlobalOpponent : null);
  // my own past team shares the ranking card's shape, but it is not a place on any board
  const isSelfOpponent = selectedSelfOpponent !== null;

  const oppMatchBundle = useMemo(() => {
    if (activeGlobalOpponent) {
      return buildGlobalClubForMatch(activeGlobalOpponent);
    }
    return buildHistoricalClubForMatch(selectedHistoricalOpponent);
  }, [activeGlobalOpponent, selectedHistoricalOpponent]);

  const activeOpponent = useMemo(() => {
    if (activeGlobalOpponent) {
      const globalBundle = buildGlobalClubForMatch(activeGlobalOpponent);
      const traitId: ManagerTraitId =
        activeGlobalOpponent.managerTraitId ?? 'big_game_hunter';
      const isDynastyOpp = activeGlobalOpponent.id.startsWith('dynasty-');
      const rankingBoardLabel = isSelfOpponent
        ? '내 명예의 전당'
        : isDynastyOpp
          ? activeGlobalOpponent.boardSource === 'all_time'
            ? '역대 왕조 TOP 30'
            : '주간 왕조 TOP 30'
          : activeGlobalOpponent.boardSource === 'all_time'
            ? '역대 TOP 30'
            : activeGlobalOpponent.boardSource === 'weekly'
              ? '주간 TOP 10'
              : '일일 랭킹';
      return {
        isGlobalRanking: true as const,
        rankingBoardLabel,
        id: `global:${activeGlobalOpponent.runId}`,
        rank: activeGlobalOpponent.rank,
        seasonLabel: isSelfOpponent
          ? rankingBoardLabel
          : `${rankingBoardLabel} ${activeGlobalOpponent.rank}위`,
        displayName: activeGlobalOpponent.clubProfile.name || activeGlobalOpponent.clubName,
        nickname: `${activeGlobalOpponent.leagueKoreanName} ${activeGlobalOpponent.finalLeagueRank}위 · ${activeGlobalOpponent.seasonScore.toLocaleString()}점`,
        managerName: activeGlobalOpponent.managerName,
        managerTraitId: traitId,
        managerRating: activeGlobalOpponent.managerRating,
        managerAvatar: activeGlobalOpponent.managerAvatar,
        userClub: activeGlobalOpponent.clubProfile,
        formation: activeGlobalOpponent.formation,
        defaultTactic: activeGlobalOpponent.defaultTactic,
        teamAvgOvr: activeGlobalOpponent.teamAvgOvr,
        chemistry: globalBundle.chemistryTotal,
        avgSynergyOvrBonus: globalBundle.avgSynergyOvrBonus,
        managerSynergyCount: globalBundle.managerSynergyCount,
      };
    }
    return {
      isGlobalRanking: false as const,
      rankingBoardLabel: '역대 강팀',
      id: selectedHistoricalOpponent.id,
      rank: null,
      seasonLabel: selectedHistoricalOpponent.seasonLabel,
      displayName: selectedHistoricalOpponent.displayName,
      nickname: selectedHistoricalOpponent.nickname,
      managerName: selectedHistoricalOpponent.managerName,
      managerTraitId: selectedHistoricalOpponent.managerTraitId,
      managerRating: selectedHistoricalOpponent.managerRating,
      managerAvatar: selectedHistoricalOpponent.managerAvatar,
      userClub: selectedHistoricalOpponent.userClub,
      formation: selectedHistoricalOpponent.formation,
      defaultTactic: selectedHistoricalOpponent.defaultTactic,
      teamAvgOvr: selectedHistoricalOpponent.teamAvgOvr,
      chemistry: selectedHistoricalOpponent.chemistry,
      avgSynergyOvrBonus: selectedHistoricalOpponent.avgSynergyOvrBonus,
      managerSynergyCount: selectedHistoricalOpponent.managerSynergyCount,
    };
  }, [activeGlobalOpponent, isSelfOpponent, selectedHistoricalOpponent]);
  const isRankingOpponent = activeOpponent.isGlobalRanking && !isSelfOpponent;
  const matchLabel = isRankingOpponent
    ? `${activeOpponent.rankingBoardLabel} 대결 · vs ${activeOpponent.displayName}`
    : `드림 매치 · vs ${activeOpponent.displayName}`;

  const oppChemistry = useMemo(
    () =>
      calculateChemistry(
        oppMatchBundle.club.formation,
        oppMatchBundle.starters,
        oppMatchBundle.club.defaultTactic,
        activeOpponent.managerTraitId,
        activeOpponent.managerRating,
      ),
    [
      oppMatchBundle.club.formation,
      oppMatchBundle.starters,
      oppMatchBundle.club.defaultTactic,
      activeOpponent.managerTraitId,
      activeOpponent.managerRating,
    ],
  );

  const career = useMemo(() => findCareerWithSquad(state), [state]);
  const unfinishedCareer = useMemo(
    () => !career && readCareerSaveSummary() !== null,
    [career],
  );
  const currentSeasonSummary = useMemo(() => {
    if (!career) return null;
    const tactic = career.season?.defaultTactic ?? career.defaultTactic;
    const curChem = calculateChemistry(
      career.formation,
      career.starters,
      tactic,
      career.manager.traitId,
    );
    return {
      tactic,
      avgOvr: starterAverageOvr(career.starters),
      chemistry: curChem.total,
    };
  }, [career]);

  const filledStarters = useMemo(
    () => starters.filter((p): p is Player => p !== null),
    [starters],
  );
  const filledBench = useMemo(
    () => bench.filter((p): p is Player => p !== null),
    [bench],
  );

  const chemistry = useMemo(
    () =>
      calculateChemistry(formation, starters, activeTactic, manager.traitId),
    [formation, starters, activeTactic, manager.traitId],
  );

  const ratings = useMemo(
    () =>
      calculateTeamRatings(
        formation,
        filledStarters,
        chemistry.total,
        manager.traitId,
        chemistry.slotSynergies,
        activeTactic,
      ),
    [formation, filledStarters, chemistry, manager.traitId, activeTactic],
  );

  const userMatchClub: Club = useMemo(
    () => ({
      id: USER_CLUB_ID,
      name: userClub.name,
      shortName: userClub.shortName,
      primaryColor: userClub.primaryColor,
      secondaryColor: userClub.secondaryColor,
      pattern: userClub.pattern,
      formation,
      defaultTactic: activeTactic,
      att: Math.round(ratings.effectiveAtt || 80),
      mid: Math.round(ratings.effectiveMid || 80),
      def: Math.round(ratings.effectiveDef || 80),
      topScorers: [
        filledStarters[10]?.name ?? filledStarters[9]?.name ?? '에이스',
        filledStarters[9]?.name ?? filledStarters[8]?.name ?? '공격수',
        filledStarters[8]?.name ?? filledStarters[7]?.name ?? '미드필더',
      ],
      isUser: true,
    }),
    [userClub, formation, activeTactic, ratings, filledStarters],
  );

  const clubsById = useMemo<Record<string, Club>>(
    () => ({
      [USER_CLUB_ID]: userMatchClub,
      [oppMatchBundle.club.id]: oppMatchBundle.club,
    }),
    [userMatchClub, oppMatchBundle.club],
  );

  const allPlayerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of filledStarters) map.set(p.id, p);
    for (const p of filledBench) map.set(p.id, p);
    for (const p of oppMatchBundle.fullRoster) map.set(p.id, p);
    return map;
  }, [filledStarters, filledBench, oppMatchBundle.fullRoster]);

  // Swap squad slots helper
  const handleSwapSquad = useCallback(
    (from: SlotRef, to: SlotRef) => {
      if (from.area === to.area && from.index === to.index) return;
      const isBenchSub = from.area !== to.area;

      // During live halftime / extra-time breaks, enforce sub limit & handle undo cleanly
      if (
        isBenchSub &&
        liveHalftime &&
        (liveHalftime.phase === 'halftime' ||
          liveHalftime.phase === 'extra_time_break' ||
          liveHalftime.phase === 'extra_time_ht')
      ) {
        const starterIdx = from.area === 'starter' ? from.index : to.index;
        const benchIdx = from.area === 'bench' ? from.index : to.index;
        const outP = starters[starterIdx];
        const inP = bench[benchIdx];
        if (!outP || !inP) return;

        const maxSubs = liveHalftime.phase === 'halftime' ? MAX_MATCH_SUBS : MAX_MATCH_SUBS + 1;
        const prevSubs = liveHalftime.liveSubs ?? [];
        const subMinute =
          liveHalftime.phase === 'halftime'
            ? 45
            : liveHalftime.phase === 'extra_time_break'
              ? 90
              : 105;
        // Check if swapping back a sub made during this same break (undo)
        const undoIdx = prevSubs.findIndex(
          (s) =>
            s.minute === subMinute &&
            s.inPlayerId === outP.id &&
            s.outPlayerId === inP.id,
        );
        if (undoIdx === -1 && liveHalftime.halftimeSubsMade >= maxSubs) {
          return;
        }
        const nextStarters = [...starters];
        const nextBench = [...bench];
        nextStarters[starterIdx] = inP;
        nextBench[benchIdx] = outP;
        setStarters(nextStarters);
        setBench(nextBench);

        setLiveHalftime((prev) => {
          if (!prev) return prev;
          const curSubs = prev.liveSubs ?? [];
          if (undoIdx >= 0) {
            return {
              ...prev,
              halftimeSubsMade: Math.max(0, prev.halftimeSubsMade - 1),
              liveSubs: curSubs.filter((_, i) => i !== undoIdx),
            };
          }
          return {
            ...prev,
            halftimeSubsMade: prev.halftimeSubsMade + 1,
            liveSubs: [
              ...curSubs,
              {
                minute: subMinute,
                outPlayerId: outP.id,
                outPlayerName: outP.name,
                inPlayerId: inP.id,
                inPlayerName: inP.name,
                slotIndex: starterIdx,
              },
            ],
          };
        });
        return;
      }

      const nextStarters = [...starters];
      const nextBench = [...bench];
      const pA =
        from.area === 'starter'
          ? nextStarters[from.index]
          : nextBench[from.index];
      const pB =
        to.area === 'starter' ? nextStarters[to.index] : nextBench[to.index];
      if (from.area === 'starter') nextStarters[from.index] = pB;
      else nextBench[from.index] = pB;
      if (to.area === 'starter') nextStarters[to.index] = pA;
      else nextBench[to.index] = pA;
      setStarters(nextStarters);
      setBench(nextBench);
      if (!liveHalftime) fitOrders(nextStarters, nextBench);
    },
    [starters, bench, liveHalftime, fitOrders],
  );

  const handleChangeFormation = useCallback(
    (nextForm: FormationId) => {
      if (nextForm === formation) return;
      const prevForm = formation;
      setFormation(nextForm);
      setStarters((prev) =>
        remapStartersForFormation(prev, prevForm, nextForm, manager.traitId, {
          individualRoles: orders.playerTactics?.individualRoles ?? null,
        }),
      );
    },
    [formation, manager.traitId, orders.playerTactics],
  );

  const handleAutoOptimize = useCallback(() => {
    const opt = optimizeBestLineup(
      starters,
      bench,
      formation,
      activeTactic,
      manager.traitId,
      undefined,
      { individualRoles: orders.playerTactics?.individualRoles ?? null },
    );
    setStarters(opt.starters);
    setBench(opt.bench);
    fitOrders(opt.starters, opt.bench);
  }, [starters, bench, formation, activeTactic, manager.traitId, orders.playerTactics, fitOrders]);

  const handleOptimizeHalftimeStarters = useCallback(
    (tacticOverride?: TacticId) => {
      setStarters((prev) =>
        optimizeCurrentStartersForFormation(
          prev,
          formation,
          tacticOverride ?? activeTactic,
          manager.traitId,
          undefined,
          { individualRoles: orders.playerTactics?.individualRoles ?? null },
        ),
      );
    },
    [formation, manager.traitId, activeTactic, orders.playerTactics],
  );

  // =========================================================================
  // Mode A: Load My Hall of Fame Team
  // =========================================================================
  const handleSelectHofTeam = (entry: HallOfFameEntry) => {
    const { starters: loadedStarters, bench: loadedBench, usedLegacyFallback } =
      reconstructHallOfFameSquad(entry);
    setUserClub({ ...entry.userClub });
    setManager({
      name: entry.managerName || DEFAULT_MANAGER_NAME,
      avatar: entry.managerAvatar ?? DEFAULT_MANAGER_AVATAR,
      traitId: entry.managerTraitId,
      rerollsRemaining: 0,
      hasSpun: true,
    });
    setFormation(entry.formation);
    setDefaultTactic(entry.defaultTactic);
    setActiveTactic(entry.defaultTactic);
    setStarters(loadedStarters);
    setBench(loadedBench);
    takeTeam(`hof-${entry.id}`, null, loadedStarters, loadedBench);
    setLegacyFallbackNotice(usedLegacyFallback);
    setChallengerSourceLabel(
      `내 명예의 전당 팀 · ${entry.userClub.name} (${entry.seasonScore.totalScore.toLocaleString()}점)`,
    );
    setMatchResult(null);
    setStage('tactics_room');
  };

  const handleSelectCurrentSeasonTeam = () => {
    if (!career) return;
    const curTactic = career.season?.defaultTactic ?? career.defaultTactic;
    setUserClub({ ...career.userClub });
    setManager({
      name: career.manager.name || DEFAULT_MANAGER_NAME,
      avatar: career.manager.avatar ?? DEFAULT_MANAGER_AVATAR,
      traitId: career.manager.traitId,
      rerollsRemaining: 0,
      hasSpun: true,
    });
    setFormation(career.formation);
    setDefaultTactic(curTactic);
    setActiveTactic(curTactic);
    setStarters([...career.starters]);
    setBench([...career.bench]);
    // the season's roles, takers, style and familiarity come along as a copy
    const brought = {
      playerTactics: career.playerTactics,
      teamStyle: career.teamStyle,
      roleFamiliarity: career.season?.roleFamiliarity,
    };
    takeTeam(
      'career',
      readDreamOrders(brought, career.starters, career.bench),
      career.starters,
      career.bench,
    );
    setLegacyFallbackNotice(false);
    setChallengerSourceLabel(`이번 시즌 팀 · ${career.userClub.name}`);
    setMatchResult(null);
    setStage('tactics_room');
  };

  // =========================================================================
  // Mode B: Instant Dream Draft
  // =========================================================================
  const handleStartInstantDraft = () => {
    setStarters(Array.from({ length: 11 }, () => null));
    setBench(Array.from({ length: 5 }, () => null));
    takeDraft(null);
    setDraft(createEmptyDraft());
    setPreviewCandidate(null);
    setDraftSelectedSlot(null);
    setLegacyFallbackNotice(false);
    setActiveTactic(defaultTactic);
    setUserClub((prev) => (prev.name.trim() ? prev : { ...prev, name: DREAM_CLUB_NAME }));
    setChallengerSourceLabel(DRAFTED_TEAM_LABEL);
    setStage('draft');
  };

  // Every stage starts at the top: on a phone the roulette sits above the pitch.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [stage]);

  // The drafted team stays on the device, so leaving or reloading does not lose the picks.
  useEffect(() => {
    const drafting = stage === 'draft';
    const draftedTeamReady =
      (stage === 'tactics_room' || stage === 'result') &&
      draft.completed &&
      challengerSourceLabel === DRAFTED_TEAM_LABEL &&
      !liveHalftime;
    if (!drafting && !draftedTeamReady) return;
    if (countDreamDraftPlayers({ starters, bench }) === 0) return;
    storeDreamDraft({
      opponentId: selectedOpponentId,
      clubName: userClub.name,
      managerTraitId: manager.traitId,
      formation,
      tactic: defaultTactic,
      leaguePool: draftLeaguePool,
      starters,
      bench,
      draft,
      playerTactics: orders.playerTactics,
      teamStyle: orders.teamStyle,
    });
  }, [
    stage,
    draft,
    challengerSourceLabel,
    liveHalftime,
    starters,
    bench,
    selectedOpponentId,
    userClub.name,
    manager.traitId,
    formation,
    defaultTactic,
    draftLeaguePool,
    orders,
  ]);

  const savedDraft = useMemo(
    () => (stage === 'select_opponent' || stage === 'select_challenger' ? loadDreamDraft() : null),
    [stage],
  );
  const savedDraftOpponent = savedDraft ? getHistoricalTeamById(savedDraft.opponentId) : null;

  const handleResumeDraft = (saved: DreamDraftProgress) => {
    setUserClub((prev) => ({ ...prev, name: saved.clubName || DREAM_CLUB_NAME }));
    setManager((prev) => ({ ...prev, traitId: saved.managerTraitId }));
    setFormation(saved.formation);
    setDefaultTactic(saved.tactic);
    setActiveTactic(saved.tactic);
    setDraftLeaguePool(saved.leaguePool);
    setStarters(saved.starters);
    setBench(saved.bench);
    takeDraft(readDreamOrders(saved, saved.starters, saved.bench));
    setDraft(saved.draft);
    setPreviewCandidate(null);
    setDraftSelectedSlot(null);
    setLegacyFallbackNotice(false);
    setMatchResult(null);
    setChallengerSourceLabel(DRAFTED_TEAM_LABEL);
    setStage(saved.draft.completed ? 'tactics_room' : 'draft');
  };

  const handleSpinDreamDraft = () => {
    const formCfg = FORMATIONS[formation];
    const isStarter = draft.currentSlotType === 'starter';
    const slot = isStarter
      ? formCfg.slots[draft.currentSlotIndex]
      : BENCH_SLOTS[draft.currentSlotIndex];
    if (!slot) return;
    const pickedIds = new Set<string>();
    for (const p of starters) if (p) pickedIds.add(p.id);
    for (const p of bench) if (p) pickedIds.add(p.id);
    const reels = spinClubRoulette(slot.subPosition, slot.position, pickedIds, {
      legendRate: DEFAULT_ROULETTE_LEGEND_RATE + 0.015, // Slight Dream Match icon flavor (4.0%)
      allowedLeagueIds: draftLeaguePool,
    });
    setPreviewCandidate(null);
    setDraft((prev) => ({ ...prev, hasSpun: true, reels }));
  };

  const handlePickDreamPlayer = (player: Player) => {
    const nextStarters = [...starters];
    const nextBench = [...bench];
    if (draft.currentSlotType === 'starter') {
      nextStarters[draft.currentSlotIndex] = player;
    } else {
      nextBench[draft.currentSlotIndex] = player;
    }
    setStarters(nextStarters);
    setBench(nextBench);
    setPreviewCandidate(null);

    const nextEmptyStarter = nextStarters.findIndex((p) => p === null);
    if (nextEmptyStarter >= 0) {
      setDraft({
        currentSlotType: 'starter',
        currentSlotIndex: nextEmptyStarter,
        hasSpun: false,
        reels: [],
        completed: false,
      });
    } else {
      const nextEmptyBench = nextBench.findIndex((p) => p === null);
      if (nextEmptyBench >= 0) {
        setDraft({
          currentSlotType: 'bench',
          currentSlotIndex: nextEmptyBench,
          hasSpun: false,
          reels: [],
          completed: false,
        });
      } else {
        setDraft({
          currentSlotType: 'bench',
          currentSlotIndex: 4,
          hasSpun: false,
          reels: [],
          completed: true,
        });
        setStage('tactics_room');
      }
    }
  };

  const handleAutoCompleteDreamDraft = () => {
    const formCfg = FORMATIONS[formation];
    const nextStarters = [...starters];
    const nextBench = [...bench];
    const pickedIds = new Set<string>();
    for (const p of nextStarters) if (p) pickedIds.add(p.id);
    for (const p of nextBench) if (p) pickedIds.add(p.id);

    for (let i = 0; i < 11; i += 1) {
      if (nextStarters[i]) continue;
      const slot = formCfg.slots[i];
      const reels = spinClubRoulette(slot.subPosition, slot.position, pickedIds, {
        legendRate: DEFAULT_ROULETTE_LEGEND_RATE + 0.015,
        allowedLeagueIds: draftLeaguePool,
      });
      const allCands = reels.flatMap((r) => r.candidates);
      const best = [...allCands].sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        nextStarters[i] = best;
        pickedIds.add(best.id);
      }
    }
    for (let i = 0; i < 5; i += 1) {
      if (nextBench[i]) continue;
      const slot = BENCH_SLOTS[i];
      const reels = spinClubRoulette(slot.subPosition, slot.position, pickedIds, {
        legendRate: DEFAULT_ROULETTE_LEGEND_RATE + 0.015,
        allowedLeagueIds: draftLeaguePool,
      });
      const allCands = reels.flatMap((r) => r.candidates);
      const best = [...allCands].sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        nextBench[i] = best;
        pickedIds.add(best.id);
      }
    }
    setStarters(nextStarters);
    setBench(nextBench);
    setPreviewCandidate(null);
    setDraft({
      currentSlotType: 'bench',
      currentSlotIndex: 4,
      hasSpun: false,
      reels: [],
      completed: true,
    });
    setStage('tactics_room');
  };

  // =========================================================================
  // Match Engine Helpers (Instant Sim + Full 2D Live Broadcast w/ ET & PK)
  // =========================================================================
  /** What my men were told, for every stage: as it stands now, a role given in this very click included. */
  const interventionLog = liveHalftime?.interventionLog;
  const ordersNow = useCallback(
    (log: LiveHalftimeState['interventionLog'] = interventionLog) =>
      dreamOrderContext(latestOrders.current, manager.traitId, log),
    [latestOrders, manager.traitId, interventionLog],
  );
  /** The legs left at a break. */
  const captureLegs = useCallback(
    (at: Parameters<typeof captureLineupStaminaSnapshot>[0]) =>
      captureLineupStaminaSnapshot({
        ...at,
        teamStyleStaminaMult: resolveTeamStyleStaminaMultFor(at.tactic, latestOrders.current.teamStyle),
      }),
    [latestOrders],
  );

  const buildUserContext = useCallback(
    (overrides?: {
      tactic?: TacticId;
      halftimeAdjusted?: boolean;
      halftimeSubsMade?: number;
      halftimeSubIds?: string[];
      firstHalfStarters?: Player[];
      liveSubs?: LiveSubRecord[];
      allowAutoSubs?: boolean;
      touchlineDirectives?: LiveTouchlineDirectives;
      touchlineTimeline?: LiveTouchlineSegment[];
      staminaSnapshotByPlayerId?: Record<string, number>;
      staminaSnapshotMinute?: number;
      interventionLog?: LiveHalftimeState['interventionLog'];
      liveMoraleAverage?: number;
      liveFromMinute?: number;
    }) => {
      const tacticToUse = overrides?.tactic ?? activeTactic;
      const currentStarters = starters.filter((p): p is Player => p !== null);
      const currentBench = bench.filter((p): p is Player => p !== null);
      const curChem = calculateChemistry(
        formation,
        currentStarters,
        tacticToUse,
        manager.traitId,
      );
      const curRatings = calculateTeamRatings(
        formation,
        currentStarters,
        curChem.total,
        manager.traitId,
        curChem.slotSynergies,
        tacticToUse,
      );
      return {
        userClubId: USER_CLUB_ID,
        formation,
        tactic: tacticToUse,
        starters: currentStarters,
        bench: currentBench,
        chemistry: curChem.total,
        ratings: curRatings,
        slotSynergies: curChem.slotSynergies,
        managerTraitId: manager.traitId,
        halftimeAdjusted: overrides?.halftimeAdjusted ?? false,
        halftimeSubsMade: overrides?.halftimeSubsMade ?? 0,
        halftimeSubIds: overrides?.halftimeSubIds ?? [],
        firstHalfStarters: overrides?.firstHalfStarters,
        liveSubs: overrides?.liveSubs ?? [],
        allowAutoSubs: overrides?.allowAutoSubs ?? true,
        touchlineDirectives: overrides?.touchlineDirectives,
        touchlineTimeline: overrides?.touchlineTimeline,
        staminaSnapshotByPlayerId: overrides?.staminaSnapshotByPlayerId,
        staminaSnapshotMinute: overrides?.staminaSnapshotMinute,
        liveMoraleAverage: overrides?.liveMoraleAverage,
        liveFromMinute: overrides?.liveFromMinute,
        opponentRank: 1,
        ...ordersNow(overrides?.interventionLog),
      };
    },
    [activeTactic, starters, bench, formation, manager.traitId, ordersNow],
  );

  const finalizeDreamResult = useCallback(
    (played: MatchResult) => {
      // v14.2 every goal on the record is on its man's row once, as in the season
      const result = reconcileMatchCreditRatings(played, (_teamId, playerId) => {
        const p = allPlayerLookup.get(playerId);
        return p && { playerName: p.name, position: p.position, subPosition: getPrimarySubPosition(p) };
      });
      // Restore pre-match starting XI after live substitutions
      if (preMatchLineupRef.current) {
        const { starters: kickoffStarters, bench: kickoffBench } = preMatchLineupRef.current;
        setStarters(kickoffStarters);
        setBench(kickoffBench);
        setFormation(preMatchLineupRef.current.formation);
        fitOrders(kickoffStarters, kickoffBench);
        preMatchLineupRef.current = null;
      }
      setLiveHalftime(null);
      setMatchResult(result);
      setStage('result');

      const ug = result.homeGoals;
      const og = result.awayGoals;
      let outcome: 'W' | 'D' | 'L' = ug > og ? 'W' : ug < og ? 'L' : 'D';
      let scoreLabel = `${ug}-${og}`;
      if (result.extraTime?.penalties) {
        const wonPk = result.extraTime.penalties.winnerTeamId === USER_CLUB_ID;
        outcome = wonPk ? 'W' : 'L';
        scoreLabel = `${ug}-${og} (PK ${result.extraTime.penalties.homePenGoals}-${result.extraTime.penalties.awayPenGoals})`;
      } else if (result.extraTime) {
        scoreLabel = `${ug}-${og} (연장)`;
      }

      recordDreamMatchOutcome({
        historicalTeamId: activeOpponent.id,
        outcome,
        scoreLabel,
      });
    },
    [recordDreamMatchOutcome, activeOpponent.id, allPlayerLookup, fitOrders],
  );

  const handleStartLiveDreamMatch = () => {
    preMatchLineupRef.current = {
      starters: [...starters],
      bench: [...bench],
      formation,
    };
    const fixture: Fixture = {
      id: `dream-${activeOpponent.id}-${Date.now()}`,
      round: 1,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: oppMatchBundle.club.id,
      played: false,
    };
    const ht = simulateFirstHalf({
      fixture,
      homeClub: userMatchClub,
      awayClub: oppMatchBundle.club,
      homeRoster: filledStarters,
      awayRoster: oppMatchBundle.starters,
      userContext: buildUserContext({ tactic: activeTactic }),
    });
    setLiveHalftime({
      ...ht,
      competition: 'ucl',
      competitionLabel: matchLabel,
      isKnockoutDecider: knockoutRules,
      touchlineTimeline: [
        {
          fromMinute: 0,
          tempo: 'balanced',
          markerPlayerId: null,
          tactic: activeTactic,
        },
      ],
      phase: 'first_half',
    });
  };

  const handleSimulateInstantDreamMatch = () => {
    const fixture: Fixture = {
      id: `dream-${activeOpponent.id}-${Date.now()}`,
      round: 1,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: oppMatchBundle.club.id,
      played: false,
    };
    let result = simulateMatch(
      fixture,
      userMatchClub,
      oppMatchBundle.club,
      filledStarters,
      oppMatchBundle.starters,
      buildUserContext({ tactic: activeTactic, allowAutoSubs: true }),
    );
    result = {
      ...result,
      competition: 'ucl',
      competitionLabel: matchLabel,
    };
    if (knockoutRules && result.homeGoals === result.awayGoals) {
      result = simulateExtraTimeAndPenalties({
        baseResult: result,
        homeClub: userMatchClub,
        awayClub: oppMatchBundle.club,
        homeRoster: filledStarters,
        awayRoster: oppMatchBundle.starters,
        userContext: buildUserContext({ tactic: activeTactic }),
      });
    }
    finalizeDreamResult(result);
  };

  // LiveMatchBroadcast Override Adapter
  const opponentPlan = useMemo(
    () => (liveHalftime ? dreamOpponentPlanNow(oppMatchBundle.club, oppMatchBundle.starters, liveHalftime) : null),
    [liveHalftime, oppMatchBundle],
  );
  const liveOverride: LiveMatchBroadcastOverride | undefined = useMemo(() => {
    if (!liveHalftime) return undefined;
    return {
      state: {
        formation,
        defaultTactic,
        starters,
        bench,
        manager,
        userClub,
        season: {
          liveHalftime,
          allPlayerStats: {},
        },
      },
      simSeed: liveHalftime.fixtureId,
      opponentRoster: oppMatchBundle?.starters ?? [],
      opponentManagerOverride: {
        name: activeOpponent.managerName,
        ovr: activeOpponent.managerRating,
        traitId: activeOpponent.managerTraitId,
      },
      soloControls: true,
      myPlayerTactics: orders.playerTactics,
      myRoleFamiliarity: orders.roleFamiliarity,
      onEditPlayerTactics: (change) => editOrders(change, starters, bench, true),
      homePlayerTacticsOverride: orders.playerTactics,
      homeTeamStyleOverride: orders.teamStyle,
      awayPlayerTacticsOverride: opponentPlan?.playerTactics ?? null,
      awayTeamStyleOverride: opponentPlan?.teamStyle ?? null,
      chemistry,
      // v12.86 the dream match is decided on the pitch, as a solo match is
      applyLiveHalfOutcome: (outcome) => {
        // v12.87 a live extra time is settled from the pitch's 120' score (a shoot-out from the men who
        // finished the match, rolled from the fixture's own seed so both writes agree)
        const settle = (merged: MatchResult) =>
          settleExtraTimeAfterPlay({
            result: merged,
            homeClub: userMatchClub,
            awayClub: oppMatchBundle.club,
            homeRoster: filledStarters,
            awayRoster: oppMatchBundle.starters,
            homePenaltyTakerId: latestOrders.current.playerTactics?.setPieceTakers.penaltyPlayerId ?? null,
            rng: createMatchRng(`${liveHalftime.fixtureId}|pens-live`),
          });
        const next = applyLiveHalfToHalftime(liveHalftime, outcome, settle);
        if (next === liveHalftime) return;
        liveAppliedRef.current = { base: liveHalftime, next };
        setLiveHalftime((prev) => (prev ? applyLiveHalfToHalftime(prev, outcome, settle) : prev));
      },
      changeFormation: handleChangeFormation,
      optimizeHalftimeStarters: handleOptimizeHalftimeStarters,
      swapSquadPositions: handleSwapSquad,
      enterHalftimeLocker: () => {
        setLiveHalftime((prev) => {
          if (!prev) return prev;
          const frozen45 =
            prev.staminaSnapshotMinute === 45 && prev.staminaSnapshotByPlayerId
              ? prev.staminaSnapshotByPlayerId
              : captureLegs({
                  starters,
                  formation,
                  tactic: prev.userTacticAtKickoff,
                  minute: 45,
                  managerTraitId: manager.traitId,
                  tempoMode: prev.touchlineDirectives?.tempo ?? 'balanced',
                  manMarkMarkerId:
                    prev.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                  touchlineTimeline: prev.touchlineTimeline,
                });
          return {
            ...prev,
            phase: 'halftime',
            staminaSnapshotByPlayerId: frozen45,
            staminaSnapshotMinute: 45,
          };
        });
      },
      startSecondHalfBroadcast: ({
        secondHalfTactic,
        subPlayerIds = [],
        firstHalfStarters,
      }) => {
        setActiveTactic(secondHalfTactic);
        const htAdjusted =
          secondHalfTactic !== liveHalftime.userTacticAtKickoff ||
          subPlayerIds.length > 0;
        const totalHtSubs = Math.max(
          liveHalftime.halftimeSubsMade,
          subPlayerIds.length,
        );
        const frozen45 =
          liveHalftime.staminaSnapshotMinute === 45 &&
          liveHalftime.staminaSnapshotByPlayerId
            ? liveHalftime.staminaSnapshotByPlayerId
            : captureLegs({
                starters:
                  firstHalfStarters && firstHalfStarters.length > 0
                    ? firstHalfStarters
                    : starters,
                formation: liveHalftime.userFormationAtKickoff,
                tactic: liveHalftime.userTacticAtKickoff,
                minute: 45,
                managerTraitId: manager.traitId,
                tempoMode: liveHalftime.touchlineDirectives?.tempo ?? 'balanced',
                manMarkMarkerId:
                  liveHalftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                touchlineTimeline: liveHalftime.touchlineTimeline,
              });
        const nextTimeline = appendTacticSegment(
          liveHalftime.touchlineTimeline,
          45,
          secondHalfTactic,
          liveHalftime.userTacticAtKickoff,
          liveHalftime.touchlineDirectives,
        );
        const fullResult = simulateSecondHalf({
          halftime: {
            ...liveHalftime,
            halftimeSubsMade: totalHtSubs,
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen45,
            staminaSnapshotMinute: 45,
          },
          homeClub: userMatchClub,
          awayClub: oppMatchBundle.club,
          homeRoster: filledStarters,
          awayRoster: oppMatchBundle.fullRoster,
          userContext: buildUserContext({
            tactic: secondHalfTactic,
            halftimeAdjusted: htAdjusted,
            halftimeSubsMade: totalHtSubs,
            halftimeSubIds: subPlayerIds,
            firstHalfStarters,
            liveSubs: liveHalftime.liveSubs,
            allowAutoSubs: false,
            touchlineDirectives: liveHalftime.touchlineDirectives,
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen45,
            staminaSnapshotMinute: 45,
          }),
        });
        setLiveHalftime((prev) =>
          prev
            ? {
                ...prev,
                phase: 'second_half',
                halftimeSubsMade: Math.max(
                  prev.halftimeSubsMade,
                  subPlayerIds.length,
                ),
                homeTactic: fullResult.homeTactic,
                awayTactic: fullResult.awayTactic,
                homeFormation: fullResult.homeFormation,
                awayFormation: fullResult.awayFormation,
                aiHalftimeAdjustment: fullResult.aiHalftimeAdjustment,
                touchlineTimeline: nextTimeline,
                staminaSnapshotByPlayerId: frozen45,
                staminaSnapshotMinute: 45,
                fullMatchResult: {
                  ...fullResult,
                  competition: 'ucl',
                  competitionLabel: prev.competitionLabel,
                },
              }
            : prev,
        );
      },
      applySecondHalfLiveSub: ({
        minute,
        subs,
        nextStarters,
        nextBench,
        firstHalfStarters,
        halftimeSubIds,
      }) => {
        if (!liveHalftime.fullMatchResult) return;
        const updatedStarters = nextStarters ?? starters;
        const updatedBench = nextBench ?? bench;
        setStarters(updatedStarters);
        setBench(updatedBench);

        const newRecords: LiveSubRecord[] = subs.map((s) => {
          const outP =
            allPlayerLookup.get(s.outPlayerId ?? '') ??
            (typeof s.starterIndex === 'number' ? starters[s.starterIndex] : null);
          const inP =
            allPlayerLookup.get(s.inPlayerId ?? '') ??
            (typeof s.benchIndex === 'number' ? bench[s.benchIndex] : null);
          return {
            minute,
            outPlayerId: s.outPlayerId ?? outP?.id ?? '',
            outPlayerName: outP?.name ?? '교체 아웃',
            inPlayerId: s.inPlayerId ?? inP?.id ?? '',
            inPlayerName: inP?.name ?? '교체 인',
            slotIndex: s.starterIndex ?? 0,
          };
        });
        const allSubsSoFar = [...(liveHalftime.liveSubs ?? []), ...newRecords];
        const filledNextStarters = updatedStarters.filter(
          (p): p is Player => p !== null,
        );
        const filledNextBench = updatedBench.filter(
          (p): p is Player => p !== null,
        );
        const subTactic = liveHalftime.homeTactic ?? activeTactic;
        const curChem = calculateChemistry(
          formation,
          filledNextStarters,
          subTactic,
          manager.traitId,
        );
        const curRatings = calculateTeamRatings(
          formation,
          filledNextStarters,
          curChem.total,
          manager.traitId,
          curChem.slotSynergies,
          subTactic,
        );

        const resim = resimulateRemainingSecondHalf({
          halftime: liveHalftime,
          currentResult: liveHalftime.fullMatchResult,
          fromMinute: minute,
          newSubs: newRecords,
          allSubsSoFar,
          homeClub: userMatchClub,
          awayClub: oppMatchBundle.club,
          homeRoster: filledNextStarters,
          awayRoster: oppMatchBundle.starters,
          userContext: {
            userClubId: USER_CLUB_ID,
            formation,
            tactic: subTactic,
            starters: filledNextStarters,
            bench: filledNextBench,
            chemistry: curChem.total,
            ratings: curRatings,
            slotSynergies: curChem.slotSynergies,
            managerTraitId: manager.traitId,
            halftimeAdjusted: true,
            halftimeSubsMade: liveHalftime.halftimeSubsMade + newRecords.length,
            halftimeSubIds,
            firstHalfStarters,
            liveSubs: allSubsSoFar,
            touchlineDirectives: liveHalftime.touchlineDirectives,
            touchlineTimeline: liveHalftime.touchlineTimeline,
            staminaSnapshotByPlayerId: liveHalftime.staminaSnapshotByPlayerId,
            staminaSnapshotMinute: liveHalftime.staminaSnapshotMinute,
            allowAutoSubs: false,
            opponentRank: 1,
            ...ordersNow(),
          },
        });
        setLiveHalftime((prev) =>
          prev
            ? {
                ...prev,
                halftimeSubsMade: prev.halftimeSubsMade + newRecords.length,
                liveSubs: allSubsSoFar,
                fullMatchResult: {
                  ...resim,
                  competition: 'ucl',
                  competitionLabel: prev.competitionLabel,
                },
              }
            : prev,
        );
      },
      applyLiveTouchlineDirectives: ({
        minute,
        directives,
        firstHalfStarters,
        halftimeSubIds,
        liveMoraleAverage,
        roleChange,
        roleChangeNote,
      }) => {
        const effectiveChangeMinute =
          liveHalftime.phase === 'halftime'
            ? 45
            : liveHalftime.phase === 'extra_time_break'
              ? 90
              : liveHalftime.phase === 'extra_time_ht'
                ? 105
                : minute;
        const curTactic =
          liveHalftime.fullMatchResult?.homeTactic ??
          liveHalftime.homeTactic ??
          activeTactic;
        const nextTimeline = appendTouchlineSegment(
          liveHalftime.touchlineTimeline,
          effectiveChangeMinute,
          directives,
          curTactic,
          liveHalftime.userTacticAtKickoff,
        );
        // a role handed out with the order is one of my moments in the match
        const nextLog =
          roleChange && roleChangeNote
            ? [
                ...(liveHalftime.interventionLog ?? []),
                { minute: effectiveChangeMinute, kind: 'role' as const, label: roleChangeNote, ...roleChange },
              ]
            : liveHalftime.interventionLog;
        if (
          liveHalftime.phase === 'halftime' ||
          liveHalftime.phase === 'extra_time_break' ||
          liveHalftime.phase === 'extra_time_ht' ||
          liveHalftime.phase === 'penalties'
        ) {
          setLiveHalftime((prev) =>
            prev
              ? {
                  ...prev,
                  touchlineDirectives: directives,
                  touchlineTimeline: nextTimeline,
                  interventionLog: nextLog,
                }
              : prev,
          );
          return;
        }
        const userCtx = buildUserContext({
          tactic: curTactic,
          halftimeAdjusted: liveHalftime.phase !== 'first_half',
          halftimeSubsMade: liveHalftime.halftimeSubsMade,
          halftimeSubIds: halftimeSubIds ?? [],
          firstHalfStarters,
          liveSubs: liveHalftime.liveSubs ?? [],
          allowAutoSubs: false,
          touchlineDirectives: directives,
          touchlineTimeline: nextTimeline,
          staminaSnapshotByPlayerId: liveHalftime.staminaSnapshotByPlayerId,
          staminaSnapshotMinute: liveHalftime.staminaSnapshotMinute,
          interventionLog: nextLog,
          // the men's spirits count from the first encouragement on
          ...(directives.encouragements?.length ? { liveMoraleAverage, liveFromMinute: minute } : {}),
        });
        if (liveHalftime.phase === 'first_half') {
          const updatedHt = resimulateRemainingFirstHalf({
            halftime: liveHalftime,
            fromMinute: minute,
            homeClub: userMatchClub,
            awayClub: oppMatchBundle.club,
            homeRoster: filledStarters,
            awayRoster: oppMatchBundle.starters,
            userContext: userCtx,
          });
          setLiveHalftime({
            ...updatedHt,
            touchlineDirectives: directives,
            touchlineTimeline: nextTimeline,
            interventionLog: nextLog,
          });
          return;
        }
        if (liveHalftime.phase === 'second_half' && liveHalftime.fullMatchResult) {
          const updatedRes = resimulateRemainingSecondHalf({
            halftime: {
              ...liveHalftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
            },
            currentResult: liveHalftime.fullMatchResult,
            fromMinute: minute,
            newSubs: [],
            allSubsSoFar: liveHalftime.liveSubs ?? [],
            homeClub: userMatchClub,
            awayClub: oppMatchBundle.club,
            homeRoster: filledStarters,
            awayRoster: oppMatchBundle.starters,
            userContext: userCtx,
          });
          setLiveHalftime((prev) =>
            prev
              ? {
                  ...prev,
                  touchlineDirectives: directives,
                  touchlineTimeline: nextTimeline,
                  interventionLog: nextLog,
                  fullMatchResult: {
                    ...updatedRes,
                    competition: 'ucl',
                    competitionLabel: prev.competitionLabel,
                  },
                }
              : prev,
          );
          return;
        }
        if (
          (liveHalftime.phase === 'extra_time' ||
            liveHalftime.phase === 'extra_time_2') &&
          liveHalftime.fullMatchResult
        ) {
          const endMinute: 105 | 120 =
            liveHalftime.phase === 'extra_time' ? 105 : 120;
          const updatedEt = resimulateRemainingExtraTime({
            halftime: {
              ...liveHalftime,
              touchlineDirectives: directives,
              touchlineTimeline: nextTimeline,
            },
            currentResult: liveHalftime.fullMatchResult,
            fromMinute: minute,
            endMinute,
            homeClub: userMatchClub,
            awayClub: oppMatchBundle.club,
            homeRoster: filledStarters,
            awayRoster: oppMatchBundle.starters,
            userContext: userCtx,
          });
          setLiveHalftime((prev) =>
            prev
              ? {
                  ...prev,
                  touchlineDirectives: directives,
                  touchlineTimeline: nextTimeline,
                  interventionLog: nextLog,
                  ...(prev.phase === 'extra_time'
                    ? {
                        etFirstHalfResult: {
                          ...updatedEt,
                          competition: 'ucl',
                          competitionLabel: prev.competitionLabel,
                        },
                      }
                    : {}),
                  fullMatchResult: {
                    ...updatedEt,
                    competition: 'ucl',
                    competitionLabel: prev.competitionLabel,
                  },
                }
              : prev,
          );
        }
      },
      enterExtraTimeBreak: () => {
        setLiveHalftime((prev) => {
          if (!prev) return prev;
          const played2nd = prev.fullMatchResult?.homeTactic ?? prev.homeTactic;
          const enteredAt90: Record<string, number> = {};
          for (const rec of prev.liveSubs ?? []) {
            enteredAt90[rec.inPlayerId] = rec.minute;
          }
          const frozen90 =
            prev.staminaSnapshotMinute === 90 && prev.staminaSnapshotByPlayerId
              ? prev.staminaSnapshotByPlayerId
              : captureLegs({
                  starters,
                  formation,
                  tactic: played2nd,
                  minute: 90,
                  enteredAtMinute: enteredAt90,
                  prevSnapshot: prev.staminaSnapshotByPlayerId,
                  prevSnapshotMinute: prev.staminaSnapshotMinute,
                  managerTraitId: manager.traitId,
                  tempoMode: prev.touchlineDirectives?.tempo ?? 'balanced',
                  manMarkMarkerId:
                    prev.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                  touchlineTimeline: prev.touchlineTimeline,
                });
          return {
            ...prev,
            phase: 'extra_time_break',
            staminaSnapshotByPlayerId: frozen90,
            staminaSnapshotMinute: 90,
          };
        });
      },
      startExtraTimeBroadcast: (params) => {
        if (!liveHalftime.fullMatchResult) return;
        const etTactic = params?.etTactic ?? activeTactic;
        setActiveTactic(etTactic);
        const nextEtSubIds = extraTimeSubIdsOf(liveHalftime);
        const nextStarters = [...starters];
        const nextBench = [...bench];
        if (params?.extraSub) {
          const { starterIndex, benchIndex } = params.extraSub;
          const outP = nextStarters[starterIndex];
          const inP = nextBench[benchIndex];
          if (outP && inP) {
            nextStarters[starterIndex] = inP;
            nextBench[benchIndex] = outP;
            nextEtSubIds.push(inP.id);
            setStarters(nextStarters);
            setBench(nextBench);
          }
        }
        const activeXI = nextStarters.filter((p): p is Player => p !== null);
        const played2nd = liveHalftime.fullMatchResult.homeTactic;
        const enteredAt90: Record<string, number> = {};
        for (const rec of liveHalftime.liveSubs ?? []) {
          enteredAt90[rec.inPlayerId] = rec.minute;
        }
        const frozen90 =
          liveHalftime.staminaSnapshotMinute === 90 &&
          liveHalftime.staminaSnapshotByPlayerId
            ? liveHalftime.staminaSnapshotByPlayerId
            : captureLegs({
                starters,
                formation,
                tactic: played2nd,
                minute: 90,
                enteredAtMinute: enteredAt90,
                prevSnapshot: liveHalftime.staminaSnapshotByPlayerId,
                prevSnapshotMinute: liveHalftime.staminaSnapshotMinute,
                managerTraitId: manager.traitId,
                tempoMode: liveHalftime.touchlineDirectives?.tempo ?? 'balanced',
                manMarkMarkerId:
                  liveHalftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                touchlineTimeline: liveHalftime.touchlineTimeline,
              });
        const nextTimeline = appendTacticSegment(
          liveHalftime.touchlineTimeline,
          90,
          etTactic,
          liveHalftime.userTacticAtKickoff,
          liveHalftime.touchlineDirectives,
        );
        const et1Res = simulateExtraTimeFirstHalf({
          baseResult: liveHalftime.fullMatchResult,
          homeClub: userMatchClub,
          awayClub: oppMatchBundle.club,
          homeRoster: activeXI,
          awayRoster: oppMatchBundle.starters,
          userContext: {
            ...buildUserContext({
              tactic: etTactic,
              halftimeAdjusted: true,
              halftimeSubIds: params?.halftimeSubIds ?? [],
              firstHalfStarters: params?.firstHalfStarters,
              liveSubs: liveHalftime.liveSubs ?? [],
              allowAutoSubs: false,
              touchlineDirectives: liveHalftime.touchlineDirectives,
              touchlineTimeline: nextTimeline,
              staminaSnapshotByPlayerId: frozen90,
              staminaSnapshotMinute: 90,
            }),
            starters: activeXI,
          },
          extraTimeSubIds: nextEtSubIds,
        });
        const taggedEt1: MatchResult = {
          ...et1Res,
          competition: 'ucl',
          competitionLabel: liveHalftime.competitionLabel,
        };
        setLiveHalftime((prev) =>
          prev
            ? {
                ...prev,
                phase: 'extra_time',
                homeTactic: etTactic,
                touchlineTimeline: nextTimeline,
                staminaSnapshotByPlayerId: frozen90,
                staminaSnapshotMinute: 90,
                etFirstHalfResult: taggedEt1,
                fullMatchResult: taggedEt1,
                // v12.87 the counts the extra-time first half kicks off from (its pitch starts there)
                etBaseMetrics: { at90: livePeriodMetricsOf(liveHalftime.fullMatchResult ?? taggedEt1) },
              }
            : prev,
        );
      },
      enterEtHalftimeLocker: () => {
        setLiveHalftime((prev) => {
          if (!prev) return prev;
          const playedEt1 =
            prev.etFirstHalfResult?.homeTactic ??
            prev.fullMatchResult?.homeTactic ??
            prev.homeTactic;
          const enteredAt105: Record<string, number> = {};
          for (const rec of prev.liveSubs ?? []) {
            enteredAt105[rec.inPlayerId] = rec.minute;
          }
          const frozen105 =
            prev.staminaSnapshotMinute === 105 && prev.staminaSnapshotByPlayerId
              ? prev.staminaSnapshotByPlayerId
              : captureLegs({
                  starters,
                  formation,
                  tactic: playedEt1,
                  minute: 105,
                  enteredAtMinute: enteredAt105,
                  prevSnapshot: prev.staminaSnapshotByPlayerId,
                  prevSnapshotMinute: prev.staminaSnapshotMinute,
                  managerTraitId: manager.traitId,
                  tempoMode: prev.touchlineDirectives?.tempo ?? 'balanced',
                  manMarkMarkerId:
                    prev.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                  touchlineTimeline: prev.touchlineTimeline,
                });
          return {
            ...prev,
            phase: 'extra_time_ht',
            staminaSnapshotByPlayerId: frozen105,
            staminaSnapshotMinute: 105,
          };
        });
      },
      startEtSecondHalfBroadcast: (params) => {
        const et1Base =
          liveHalftime.etFirstHalfResult ?? liveHalftime.fullMatchResult;
        if (!et1Base) return;
        const etTactic = params?.etTactic ?? activeTactic;
        setActiveTactic(etTactic);
        const enteredAt105: Record<string, number> = {};
        for (const rec of liveHalftime.liveSubs ?? []) {
          enteredAt105[rec.inPlayerId] = rec.minute;
        }
        const frozen105 =
          liveHalftime.staminaSnapshotMinute === 105 &&
          liveHalftime.staminaSnapshotByPlayerId
            ? liveHalftime.staminaSnapshotByPlayerId
            : captureLegs({
                starters,
                formation,
                tactic: et1Base.homeTactic,
                minute: 105,
                enteredAtMinute: enteredAt105,
                prevSnapshot: liveHalftime.staminaSnapshotByPlayerId,
                prevSnapshotMinute: liveHalftime.staminaSnapshotMinute,
                managerTraitId: manager.traitId,
                tempoMode: liveHalftime.touchlineDirectives?.tempo ?? 'balanced',
                manMarkMarkerId:
                  liveHalftime.touchlineDirectives?.manMark?.markerPlayerId ?? null,
                touchlineTimeline: liveHalftime.touchlineTimeline,
              });
        const nextTimeline = appendTacticSegment(
          liveHalftime.touchlineTimeline,
          105,
          etTactic,
          liveHalftime.userTacticAtKickoff,
          liveHalftime.touchlineDirectives,
        );
        const et2Res = simulateExtraTimeSecondHalfAndPenalties({
          et1Result: et1Base,
          homeClub: userMatchClub,
          awayClub: oppMatchBundle.club,
          homeRoster: filledStarters,
          awayRoster: oppMatchBundle.starters,
          userContext: buildUserContext({
            tactic: etTactic,
            halftimeAdjusted: true,
            halftimeSubIds: params?.halftimeSubIds ?? [],
            firstHalfStarters: params?.firstHalfStarters,
            liveSubs: liveHalftime.liveSubs ?? [],
            allowAutoSubs: false,
            touchlineDirectives: liveHalftime.touchlineDirectives,
            touchlineTimeline: nextTimeline,
            staminaSnapshotByPlayerId: frozen105,
            staminaSnapshotMinute: 105,
          }),
          extraTimeSubIds: extraTimeSubIdsOf(liveHalftime),
        });
        setLiveHalftime((prev) =>
          prev
            ? {
                ...prev,
                phase: 'extra_time_2',
                homeTactic: etTactic,
                touchlineTimeline: nextTimeline,
                staminaSnapshotByPlayerId: frozen105,
                staminaSnapshotMinute: 105,
                etBaseMetrics: { ...prev.etBaseMetrics, at105: livePeriodMetricsOf(et1Base) },
                fullMatchResult: {
                  ...et2Res,
                  competition: 'ucl',
                  competitionLabel: prev.competitionLabel,
                },
              }
            : prev,
        );
      },
      enterPenaltyShootout: () => {
        setLiveHalftime((prev) =>
          prev ? { ...prev, phase: 'penalties' } : prev,
        );
      },
      commitLiveMatch: (secondHalfTacticOverride) => {
        const tacticToUse = secondHalfTacticOverride ?? activeTactic;
        // v12.86 a half the pitch decided in this same click (an instant finish) is already the record
        const applied = liveAppliedRef.current;
        const ht = applied && applied.base === liveHalftime ? applied.next : liveHalftime;
        let finalRes = ht.fullMatchResult ?? ht.etFirstHalfResult;
        if (!finalRes) {
          finalRes = simulateSecondHalf({
            halftime: ht,
            homeClub: userMatchClub,
            awayClub: oppMatchBundle.club,
            homeRoster: filledStarters,
            awayRoster: oppMatchBundle.starters,
            userContext: buildUserContext({
              tactic: tacticToUse,
              allowAutoSubs: true,
            }),
          });
        }
        if (knockoutRules) {
          if (
            (ht.phase === 'extra_time' ||
              ht.phase === 'extra_time_ht') &&
            ht.etFirstHalfResult
          ) {
            finalRes = simulateExtraTimeSecondHalfAndPenalties({
              et1Result: ht.etFirstHalfResult,
              homeClub: userMatchClub,
              awayClub: oppMatchBundle.club,
              homeRoster: filledStarters,
              awayRoster: oppMatchBundle.starters,
              userContext: buildUserContext({
                tactic: tacticToUse,
                halftimeAdjusted: true,
                liveSubs: ht.liveSubs ?? [],
                allowAutoSubs: true,
              }),
              extraTimeSubIds: extraTimeSubIdsOf(ht),
            });
          } else if (
            finalRes.homeGoals === finalRes.awayGoals &&
            !finalRes.extraTime?.penalties
          ) {
            finalRes = simulateExtraTimeAndPenalties({
              baseResult: finalRes,
              homeClub: userMatchClub,
              awayClub: oppMatchBundle.club,
              homeRoster: filledStarters,
              awayRoster: oppMatchBundle.starters,
              userContext: buildUserContext({ tactic: tacticToUse }),
            });
          }
        }
        finalizeDreamResult({
          ...finalRes,
          competition: 'ucl',
          competitionLabel: ht.competitionLabel,
        });
      },
    };
  }, [
    liveHalftime,
    formation,
    defaultTactic,
    starters,
    bench,
    manager,
    userClub,
    chemistry,
    activeTactic,
    orders,
    latestOrders,
    editOrders,
    ordersNow,
    captureLegs,
    opponentPlan,
    allPlayerLookup,
    userMatchClub,
    oppMatchBundle,
    activeOpponent,
    filledStarters,
    knockoutRules,
    handleChangeFormation,
    handleOptimizeHalftimeStarters,
    handleSwapSquad,
    buildUserContext,
    finalizeDreamResult,
  ]);

  const opponentRolePlan = useMemo(
    () => dreamOpponentRolePlan(oppMatchBundle.club, oppMatchBundle.starters),
    [oppMatchBundle],
  );
  const tellMen = (change: PlayerTacticsEdit) => editOrders(change, starters, bench, false);

  const dreamRecords = legacyState.dreamMatchRecords ?? {};

  // Draft preview calculations
  const draftCurrentSlot =
    draft.currentSlotType === 'starter'
      ? FORMATIONS[formation].slots[draft.currentSlotIndex]
      : BENCH_SLOTS[draft.currentSlotIndex];
  const draftCompletedCount = filledStarters.length + filledBench.length;
  const draftDisplayedStarters = useMemo(() => {
    if (!previewCandidate || draft.currentSlotType !== 'starter') return starters;
    const next = [...starters];
    next[draft.currentSlotIndex] = previewCandidate;
    return next;
  }, [previewCandidate, draft.currentSlotType, draft.currentSlotIndex, starters]);
  const draftDisplayedBench = useMemo(() => {
    if (!previewCandidate || draft.currentSlotType !== 'bench') return bench;
    const next = [...bench];
    next[draft.currentSlotIndex] = previewCandidate;
    return next;
  }, [previewCandidate, draft.currentSlotType, draft.currentSlotIndex, bench]);
  const draftPreviewChem = useMemo(
    () =>
      calculateChemistry(
        formation,
        draftDisplayedStarters,
        defaultTactic,
        manager.traitId,
      ),
    [formation, draftDisplayedStarters, defaultTactic, manager.traitId],
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-3 sm:px-4 py-5 space-y-5">
      {/* Top Dream Match Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-panel px-4 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="hud-title hud-title--gold text-base sm:text-lg">
                드림 매치
              </h1>
              {isRankingOpponent && (
                <span className="hud-chip border-amber-400/35 bg-amber-400/15 text-amber-300">
                  {activeOpponent.rankingBoardLabel} {activeOpponent.rank}위
                </span>
              )}
            </div>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-500 break-keep">
              진행 중인 시즌에는 영향이 없습니다
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {isRankingOpponent ? (
            <button
              type="button"
              onClick={() => {
                closeDreamMatch();
                openLegacyModal('global_top15');
              }}
              className="btn-ghost min-h-9 border-sky-400/40 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/10"
            >
              <Globe className="h-3.5 w-3.5 text-sky-300" />
              <span>{activeOpponent.rankingBoardLabel} 목록</span>
            </button>
          ) : (
            // v12.88 the challenger screen carries its own "다른 상대 고르기" (one change button per screen)
            stage !== 'select_opponent' &&
            stage !== 'select_challenger' && (
              <button
                type="button"
                onClick={() => {
                  setLiveHalftime(null);
                  setMatchResult(null);
                  setUseGlobalOpponent(false);
                  setStage('select_opponent');
                }}
                className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
              >
                상대 변경
              </button>
            )
          )}
          <button
            type="button"
            onClick={closeDreamMatch}
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-slate-400" />
            <span>나가기</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* STEP 1: Select Historical Legend Opponent                         */}
      {/* ================================================================= */}
      {stage === 'select_opponent' && (
        <div className="space-y-4">
          <DreamModeTabs active="versus" />
          {savedDraft && !savedDraft.draft.completed && savedDraftOpponent && (
            <div
              id="dream-draft-resume"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/45 bg-panel px-4 py-3"
            >
              <p className="min-w-0 text-xs text-slate-300 break-keep tabular-nums">
                <strong className="text-white">
                  뽑던 팀 {countDreamDraftPlayers(savedDraft)}/16
                </strong>{' '}
                · 상대 {savedDraftOpponent.displayName}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedSelfOpponent(null);
                  setUseGlobalOpponent(false);
                  setSelectedOpponentId(savedDraftOpponent.id);
                  handleResumeDraft(savedDraft);
                }}
                className="btn-primary min-h-9 shrink-0 px-3.5 py-1.5 text-xs"
              >
                이어 뽑기
              </button>
            </div>
          )}
          {/* Dedicated 3-Mode Arena Selector: Historical 24 Clubs vs Decade Best XI vs Self Dream Match (My HOF & Dynasty) */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setSelectedSelfOpponent(null);
                setOpponentCategory('historical');
              }}
              className={`group flex items-start justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-colors duration-150 cursor-pointer ${
                opponentCategory === 'historical'
                  ? 'border-amber-400/70 bg-amber-500/10'
                  : 'border-line bg-panel hover:bg-raised'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-sm font-extrabold ${
                      opponentCategory === 'historical' ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    역대 강팀
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed break-keep">
                  한 시즌을 지배한 실제 구단
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                {HISTORICAL_BENCHMARK_TEAMS.length}팀
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedSelfOpponent(null);
                setOpponentCategory('era_xi');
              }}
              className={`group flex items-start justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-colors duration-150 cursor-pointer ${
                opponentCategory === 'era_xi'
                  ? 'border-cyan-400/70 bg-cyan-500/10'
                  : 'border-line bg-panel hover:bg-raised'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-sm font-extrabold ${
                      opponentCategory === 'era_xi' ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    연도별 베스트 11
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed break-keep">
                  1960년대부터 2010년대까지 한 팀씩
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded border border-cyan-400/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                {ERA_BEST_XI_DREAM_TEAMS.length}팀
              </span>
            </button>

            <button
              id="dream-category-my-hof"
              type="button"
              onClick={() => setOpponentCategory('my_hof')}
              className={`group flex items-start justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-colors duration-150 cursor-pointer ${
                opponentCategory === 'my_hof'
                  ? 'border-emerald-400/70 bg-emerald-500/10'
                  : 'border-line bg-panel hover:bg-raised'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-sm font-extrabold ${
                      opponentCategory === 'my_hof' ? 'text-white' : 'text-slate-300'
                    }`}
                  >
                    내 명예의 전당
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed break-keep">
                  명예의 전당과 왕조 기록에 남은 내 팀
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                {selfHofOpponents.length}팀
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="hud-title text-sm sm:text-base">
                  {opponentCategory === 'historical'
                    ? '역대 강팀'
                    : opponentCategory === 'era_xi'
                      ? '연도별 베스트 11'
                      : '내 명예의 전당'}
                </h2>
                <InfoHelpButton
                  title="드림 매치"
                  align="left"
                  guideTab="legacy"
                  guideSection="guide-legacy-hof"
                  items={[
                    '단판입니다. 비기면 연장과 승부차기로 가고, 전술실에서 90분 무승부로 바꿔도 됩니다.',
                    '상대는 역대 강팀, 연도별 베스트 11, 내 명예의 전당 팀에서 고릅니다. 랭킹 화면에서 다른 감독의 팀에 도전해도 여기로 옵니다.',
                    '내 팀은 이번 시즌 팀이나 명예의 전당 팀을 데려오거나 16명을 새로 뽑습니다.',
                    '이번 시즌 팀은 시즌의 역할, 키커, 팀 스타일, 호흡도 가져옵니다. 여기서 바꾼 것은 시즌에 남지 않습니다.',
                  ]}
                />
              </div>
              <p className="mt-1 pl-2.5 text-xs text-slate-400 break-keep">
                {opponentCategory === 'historical'
                  ? '그 시즌의 실제 선발과 벤치, 감독 전술로 나옵니다.'
                  : opponentCategory === 'era_xi'
                    ? '그 시대를 대표하는 11명과 벤치입니다.'
                    : '명예의 전당과 왕조 기록에 남은 내 팀을 상대로 부릅니다.'}
              </p>
            </div>
          </div>

          {opponentCategory === 'my_hof' ? (
            selfHofOpponents.length === 0 ? (
              <div className="empty-state">
                아직 팀이 없습니다. 시즌 1에서 {HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}점 이상이거나
                UCL에서 우승하면 자동으로 남습니다. 나머지는 시즌 결산에서 [명예의 전당 수동 등록]을 누르세요.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {selfHofOpponents.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between rounded-lg border border-emerald-500/30 bg-panel hover:border-emerald-400/70 hover:bg-raised p-4 transition-colors duration-150 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <JerseySvg
                          primaryColor={entry.clubProfile.primaryColor}
                          secondaryColor={entry.clubProfile.secondaryColor}
                          pattern={entry.clubProfile.pattern}
                          label={entry.clubProfile.shortName}
                          size={44}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="shrink-0 whitespace-nowrap rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold text-emerald-200">
                              {entry.grade}
                            </span>
                            <span className="min-w-0 text-sm font-black leading-tight text-white break-keep">
                              {entry.clubName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums break-keep">
                            {entry.managerName} · {entry.leagueKoreanName} · {formatFormationShort(entry.formation)} · 선발 OVR {formatDecimal1(entry.teamAvgOvr)}
                          </div>
                        </div>
                      </div>
                      <div className="font-display text-lg font-black text-emerald-300 tabular-nums shrink-0">
                        {entry.seasonScore.toLocaleString()}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {entry.trophies.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="whitespace-nowrap rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200"
                        >
                          {t}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSelfOpponent(entry);
                        setUseGlobalOpponent(false);
                        setStage('select_challenger');
                      }}
                      className="btn-ghost min-h-9 w-full border-emerald-500/45 px-4 py-2 text-xs text-emerald-200 hover:bg-emerald-500/10"
                    >
                      <Swords className="w-3.5 h-3.5 text-emerald-300" />
                      도전하기
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(opponentCategory === 'historical'
              ? HISTORICAL_BENCHMARK_TEAMS
              : ERA_BEST_XI_DREAM_TEAMS
            ).map((team, idx) => {
              const rec = dreamRecords[team.id];
              const trait = MANAGER_TRAITS[team.managerTraitId];
              const isEraXi = opponentCategory === 'era_xi';
              return (
                <div
                  key={team.id}
                  className={`flex flex-col justify-between rounded-lg border border-line border-l-2 bg-panel p-4 transition-colors duration-150 hover:bg-raised ${
                    isEraXi
                      ? 'border-l-cyan-400/70'
                      : 'border-l-amber-400/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas">
                        <JerseySvg
                          primaryColor={team.userClub.primaryColor}
                          secondaryColor={team.userClub.secondaryColor}
                          pattern={team.userClub.pattern}
                          label={team.userClub.shortName}
                          size={34}
                        />
                        <span
                          className={`absolute -top-2 -left-2 flex h-5 min-w-[20px] items-center justify-center rounded px-1 text-[10px] font-black tabular-nums text-slate-950 ${
                            isEraXi ? 'bg-cyan-400' : 'bg-amber-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                      </div>

                      <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas">
                        <PixelManagerAvatar
                          avatar={team.managerAvatar}
                          clubPrimaryColor={team.userClub.primaryColor}
                          clubSecondaryColor={team.userClub.secondaryColor}
                          size={30}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="min-w-0 text-sm font-black leading-tight text-white break-keep">
                            {team.displayName}
                          </h3>
                          {isEraXi && (
                            <span className="whitespace-nowrap rounded border border-cyan-400/35 bg-cyan-400/15 px-1.5 py-px text-[10px] font-bold text-cyan-200">
                              {team.seasonLabel}
                            </span>
                          )}
                          {team.isTreble && !isEraXi && (
                            <span className="whitespace-nowrap rounded border border-amber-400/35 bg-amber-400/15 px-1.5 py-px text-[10px] font-bold text-amber-300">
                              트레블
                            </span>
                          )}
                          {rec && rec.wins > 0 && (
                            <span className="whitespace-nowrap rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold tabular-nums text-emerald-300">
                              {rec.wins}승 {rec.losses}패
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-amber-200/90 break-keep">
                          {team.managerName} · 감독 OVR {team.managerRating} · {trait.name}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-500 break-keep tabular-nums">
                          {formatFormationShort(team.formation)} · {TACTICS[team.defaultTactic].shortName}{' '}
                          <span className="whitespace-nowrap">
                            · 선발 OVR <strong className="text-white">{formatDecimal1(team.teamAvgOvr)}</strong>
                          </span>{' '}
                          <span className="whitespace-nowrap">
                            · 케미 <strong className="text-emerald-300">{team.chemistry}</strong>
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-bold text-amber-400">
                        {team.seasonScore.grade}
                      </div>
                      <div className="font-mono text-sm font-black text-white tabular-nums">
                        {team.seasonScore.totalScore.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Key Stars Preview */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                    <div className="flex flex-wrap gap-1">
                      {[...team.starters]
                        .sort((a, b) => b.ovr - a.ovr)
                        .slice(0, 3)
                        .map((star) => (
                          <button
                            key={star.id}
                            type="button"
                            onClick={() => setInspected({ player: star })}
                            className="min-h-8 rounded border border-line px-2 py-1 text-[11px] font-semibold text-slate-300 tabular-nums transition-colors duration-150 hover:border-amber-400/50 hover:bg-hover hover:text-amber-200 cursor-pointer"
                          >
                            {star.name} <span className="text-amber-300">{star.ovr}</span>
                          </button>
                        ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSelfOpponent(null);
                        setUseGlobalOpponent(false);
                        setSelectedOpponentId(team.id);
                        setStage('select_challenger');
                      }}
                      className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer shrink-0 ${
                        isEraXi
                          ? 'border-cyan-400/50 text-cyan-200 hover:bg-cyan-400/10'
                          : 'border-amber-400/50 text-amber-200 hover:bg-amber-400/10'
                      }`}
                    >
                      <Swords className="h-3.5 w-3.5" />
                      <span>도전하기</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2: Select Challenger Mode (Current Season / HOF / Draft)     */}
      {/* ================================================================= */}
      {stage === 'select_challenger' && (
        <div className="space-y-4">
          {/* Selected Opponent Summary Banner */}
          <div className="rounded-lg border border-amber-500/40 bg-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <JerseySvg
                primaryColor={activeOpponent.userClub.primaryColor}
                secondaryColor={activeOpponent.userClub.secondaryColor}
                pattern={activeOpponent.userClub.pattern}
                label={activeOpponent.userClub.shortName}
                size={48}
              />
              <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas">
                <PixelManagerAvatar
                  avatar={activeOpponent.managerAvatar}
                  clubPrimaryColor={activeOpponent.userClub.primaryColor}
                  clubSecondaryColor={activeOpponent.userClub.secondaryColor}
                  size={36}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">
                    {isRankingOpponent
                      ? `${activeOpponent.rankingBoardLabel} ${activeOpponent.rank}위`
                      : isSelfOpponent
                        ? activeOpponent.rankingBoardLabel
                        : '상대'}
                  </span>
                  <h2 className="min-w-0 text-base sm:text-lg font-black text-white break-keep">
                    {activeOpponent.displayName}
                  </h2>
                </div>
                <p className="text-xs text-amber-200 mt-0.5 break-keep">
                  {activeOpponent.managerName} · 감독 OVR {activeOpponent.managerRating} ·{' '}
                  {MANAGER_TRAITS[activeOpponent.managerTraitId].name} ·{' '}
                  {formatFormationShort(activeOpponent.formation)} · {TACTICS[activeOpponent.defaultTactic].shortName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums break-keep">
                  선발 OVR {formatDecimal1(activeOpponent.teamAvgOvr)} · 팀 케미 {activeOpponent.chemistry} · 감독 궁합{' '}
                  {activeOpponent.managerSynergyCount}명 (시너지 OVR +{activeOpponent.avgSynergyOvrBonus.toFixed(1)})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isRankingOpponent) {
                  closeDreamMatch();
                  openLegacyModal('global_top15');
                } else {
                  setStage('select_opponent');
                }
              }}
              className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
            >
              {isRankingOpponent
                ? `${activeOpponent.rankingBoardLabel} 목록`
                : '다른 상대 고르기'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Option A: Load My Squad (Ongoing Season + Hall of Fame Teams) */}
            <div
              className={`rounded-lg border border-emerald-500/35 bg-panel p-4 sm:p-5 space-y-4 ${
                activeOpponent.isGlobalRanking ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="hud-title text-base">내 팀으로 출전</h3>
                </div>
              </div>

              {/* Current Ongoing Season Squad */}
              {career && currentSeasonSummary && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-sky-400/45 bg-sky-950/25 p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <JerseySvg
                      primaryColor={career.userClub.primaryColor}
                      secondaryColor={career.userClub.secondaryColor}
                      pattern={career.userClub.pattern}
                      label={career.userClub.shortName}
                      size={32}
                    />
                    <PixelManagerAvatar
                      avatar={career.manager.avatar}
                      clubPrimaryColor={career.userClub.primaryColor}
                      clubSecondaryColor={career.userClub.secondaryColor}
                      size={26}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">
                          이번 시즌
                        </span>
                        <span className="break-keep text-xs font-black text-white">
                          {career.userClub.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400 break-keep tabular-nums">
                        {formatFormationShort(career.formation)} · {TACTICS[currentSeasonSummary.tactic].shortName} · 선발 OVR{' '}
                        {formatDecimal1(currentSeasonSummary.avgOvr)} · 케미 {currentSeasonSummary.chemistry}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSelectCurrentSeasonTeam}
                    className="btn-primary min-h-9 shrink-0 px-3.5 py-1.5 text-xs"
                  >
                    출전
                  </button>
                </div>
              )}

              {legacyState.hallOfFame.length === 0 ? (
                !career && (
                  <div className="empty-state">
                    <p>
                      {unfinishedCareer
                        ? '이번 시즌은 아직 선수를 뽑는 중입니다. 드래프트를 마치면 그 팀으로 나갑니다.'
                        : '진행 중인 시즌이나 명예의 전당 팀이 없습니다.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        closeDreamMatch();
                        if (unfinishedCareer && state.phase === 'title') resumeCareerSave();
                      }}
                      className="btn-ghost mt-2 min-h-9 px-3.5 py-1.5 text-xs"
                    >
                      {unfinishedCareer ? '드래프트 이어하기' : '나가서 시즌 시작'}
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    명예의 전당 ({legacyState.hallOfFame.length})
                  </div>
                  <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-canvas">
                    {legacyState.hallOfFame.map((entry) => {
                      const hasFull =
                        Array.isArray(entry.fullStarters) &&
                        entry.fullStarters.length >= 11;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 p-3 transition-colors duration-150 hover:bg-hover/50"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <JerseySvg
                              primaryColor={entry.userClub.primaryColor}
                              secondaryColor={entry.userClub.secondaryColor}
                              pattern={entry.userClub.pattern}
                              label={entry.userClub.shortName}
                              size={30}
                            />
                            {entry.managerAvatar && (
                              <PixelManagerAvatar
                                avatar={entry.managerAvatar}
                                clubPrimaryColor={entry.userClub.primaryColor}
                                clubSecondaryColor={entry.userClub.secondaryColor}
                                size={26}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                <span className="break-keep text-xs font-extrabold text-white">
                                  {entry.userClub.name}
                                </span>
                                <span className="shrink-0 whitespace-nowrap rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-px font-mono text-[10px] font-bold tabular-nums text-amber-300">
                                  {entry.seasonScore.grade} {entry.seasonScore.totalScore.toLocaleString()}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 break-keep tabular-nums">
                                {formatFormationShort(entry.formation)} · {TACTICS[entry.defaultTactic].shortName} · 선발 OVR {formatDecimal1(entry.teamAvgOvr)} · 케미 {entry.chemistry}
                                {!hasFull && ' · 예전 기록'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectHofTeam(entry)}
                            className="btn-ghost min-h-9 shrink-0 border-emerald-500/45 px-3.5 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/10"
                          >
                            출전
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Option B: Instant Dream Draft (Historical Teams Challenge) */}
            {!activeOpponent.isGlobalRanking && (
              <div className="flex flex-col justify-between rounded-lg border border-sky-500/35 bg-panel p-4 sm:p-5 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="hud-title hud-title--sky flex items-center gap-1.5 text-base">
                        <span>새로 뽑아서 출전</span>
                        <InfoHelpButton
                          title="새로 뽑아서 출전"
                          items={[
                            '포메이션, 전술, 감독 특성을 고르고 룰렛으로 선발 11명과 벤치 5명을 뽑습니다.',
                            '여기서는 클래식 카드가 4% 확률로 나옵니다.',
                            '남은 자리는 한 번에 채워도 됩니다.',
                          ]}
                        />
                      </h3>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {savedDraft && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-sky-400/45 bg-sky-950/25 p-3">
                      <div className="min-w-0">
                        <p className="break-keep text-xs font-black text-white">
                          {savedDraft.clubName || DREAM_CLUB_NAME}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {formatFormationShort(savedDraft.formation)} ·{' '}
                          {savedDraft.draft.completed
                            ? '지난번에 뽑은 팀'
                            : `뽑는 중 ${countDreamDraftPlayers(savedDraft)}/16`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResumeDraft(savedDraft)}
                        className="btn-primary min-h-9 shrink-0 px-3.5 py-1.5 text-xs"
                      >
                        {savedDraft.draft.completed ? '출전' : '이어 뽑기'}
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setStage('draft_setup')}
                    className="btn-ghost w-full gap-2 border-sky-400/45 px-4 py-3 text-sm text-sky-100 hover:bg-sky-500/10"
                  >
                    <Dices className="h-4 w-4 text-sky-300" />
                    <span>{savedDraft ? '16명 새로 뽑기' : '16명 뽑기'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2B-1: Quick 1-Screen Draft Setup                             */}
      {/* ================================================================= */}
      {stage === 'draft_setup' && (
        <div className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="min-w-0">
              <h2 className="hud-title text-base">
                새 팀 설정
              </h2>
              <p className="mt-1 pl-2.5 text-xs text-slate-400 break-keep">
                상대: <strong className="text-amber-300">{activeOpponent.displayName}</strong> ({formatFormationShort(activeOpponent.formation)} · {TACTICS[activeOpponent.defaultTactic].shortName})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStage('select_challenger')}
              className="min-h-9 whitespace-nowrap px-1 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
            >
              ← 뒤로
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Club Name & League Pool */}
            <div className="space-y-3">
              <div>
                <label htmlFor="dream-club-name" className="block text-xs font-bold text-slate-300 mb-1">
                  구단 이름
                </label>
                <input
                  id="dream-club-name"
                  type="text"
                  maxLength={20}
                  value={userClub.name}
                  placeholder={DREAM_CLUB_NAME}
                  onChange={(e) =>
                    setUserClub((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                />
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">
                  선수를 뽑을 리그 (1개 이상)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LEAGUES.map((lg) => {
                    const active = draftLeaguePool.includes(lg.id);
                    return (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => {
                          if (active && draftLeaguePool.length <= 1) return;
                          setDraftLeaguePool((prev) =>
                            active
                              ? prev.filter((id) => id !== lg.id)
                              : [...prev, lg.id],
                          );
                        }}
                        className={`min-h-9 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                            : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                        }`}
                      >
                        {lg.koreanName}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Formation & Default Tactic */}
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">
                  포메이션
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {FORMATION_LIST.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormation(f.id)}
                      className={`min-h-9 truncate rounded-md border px-2 py-2 text-xs font-bold tabular-nums transition-colors duration-150 cursor-pointer ${
                        formation === f.id
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                          : 'border-line text-slate-300 hover:bg-hover hover:text-white'
                      }`}
                    >
                      {formatFormationShort(f.id)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">
                  기본 전술
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TACTIC_LIST.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDefaultTactic(t.id)}
                      className={`min-h-9 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                        defaultTactic === t.id
                          ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                          : 'border-line text-slate-300 hover:bg-hover hover:text-white'
                      }`}
                    >
                      {t.shortName}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Manager Trait Picker (14 traits) */}
          <div>
            <div className="text-xs font-bold text-slate-300 mb-2">
              감독 특성
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {MANAGER_TRAIT_LIST.map((tr) => {
                const selected = manager.traitId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      setManager((prev) => ({
                        ...prev,
                        traitId: tr.id as ManagerTraitId,
                      }))
                    }
                    className={`min-w-0 rounded-md border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                      selected
                        ? 'border-amber-400/70 bg-amber-500/12'
                        : 'border-line hover:bg-hover'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-white break-keep">
                      {tr.name}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-2 break-keep">
                      {tr.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <button
              type="button"
              onClick={handleStartInstantDraft}
              className="btn-primary w-full gap-2 px-6 py-3 text-sm sm:w-auto"
            >
              <Dices className="h-4 w-4" />
              <span>드래프트 시작</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 2B-2: Instant 16-Player Dream Draft                          */}
      {/* ================================================================= */}
      {stage === 'draft' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-4 py-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="hud-title hud-title--sky whitespace-nowrap text-sm tabular-nums">
                드래프트 {draftCompletedCount}/16
              </span>
              <span className="text-xs text-slate-400">
                이번 자리:{' '}
                <strong className="text-white">
                  {draft.currentSlotType === 'starter' ? '선발' : '벤치'}{' '}
                  {draftCurrentSlot?.label}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAutoCompleteDreamDraft}
                className="btn-ghost min-h-9 border-amber-400/45 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/10"
              >
                <FastForward className="h-3.5 w-3.5 text-amber-300" />
                <span>나머지 자동 완성</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="order-2 lg:order-1 lg:col-span-5">
              <PitchBoard
                formation={formation}
                starters={draftDisplayedStarters}
                bench={draftDisplayedBench}
                chemistry={draftPreviewChem}
                managerTraitId={manager.traitId}
                tactic={activeTactic}
                baselineStarters={previewCandidate ? starters : null}
                activeSlot={
                  draftCurrentSlot
                    ? {
                        area: draft.currentSlotType,
                        index: draft.currentSlotIndex,
                      }
                    : null
                }
                previewSlot={
                  previewCandidate
                    ? {
                        area: draft.currentSlotType,
                        index: draft.currentSlotIndex,
                      }
                    : null
                }
                selectedSlot={draftSelectedSlot}
                onSlotClick={(area, index) => {
                  const ref: SlotRef = { area, index };
                  if (!draftSelectedSlot) {
                    setDraftSelectedSlot(ref);
                  } else {
                    handleSwapSquad(draftSelectedSlot, ref);
                    setDraftSelectedSlot(null);
                  }
                }}
                onSlotSwap={handleSwapSquad}
                onInspectPlayer={(p, sub) =>
                  setInspected({ player: p, slotSubPosition: sub })
                }
                draftBenchHints
                compact
              />
            </div>

            <div className="order-1 lg:order-2 lg:col-span-7">
              <RouletteReelsView
                hasSpun={draft.hasSpun}
                reels={draft.reels}
                legendRatePercent={4.0}
                targetSubPosition={draftCurrentSlot?.subPosition ?? 'CM'}
                managerTraitId={manager.traitId}
                allowedLeagueIds={draftLeaguePool}
                previewCandidate={previewCandidate}
                onSelectPreviewCandidate={setPreviewCandidate}
                previewSlotSynergy={
                  previewCandidate && draft.currentSlotType === 'starter'
                    ? (draftPreviewChem.slotSynergies[draft.currentSlotIndex] ??
                      null)
                    : null
                }
                previewChemDelta={
                  previewCandidate ? draftPreviewChem.total - chemistry.total : 0
                }
                onSpin={handleSpinDreamDraft}
                onPickPlayer={handlePickDreamPlayer}
                pickActionLabel={`${draftCurrentSlot?.label ?? ''} 영입`}
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 3: Pre-Match Day Tactics Room (Same Engine & Split Pitch!)   */}
      {/* ================================================================= */}
      {stage === 'tactics_room' && (
        <div className="space-y-4">
          {legacyFallbackNotice && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200 break-keep">
              예전 버전에서 저장한 팀입니다. 명단과 OVR은 그대로이고, 세부 능력치는 OVR에 맞춰 채웠습니다.
            </div>
          )}

          {/* Opponent Manager & Match Rules Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
              <span className="hud-chip shrink-0 border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                {challengerSourceLabel}
              </span>
              <span
                className="min-w-0 text-xs text-slate-400 break-keep"
                title={MANAGER_TRAITS[activeOpponent.managerTraitId].name}
              >
                상대 감독{' '}
                <strong className="text-amber-300">{activeOpponent.managerName}</strong>{' '}
                <span className="tabular-nums text-slate-300">{activeOpponent.managerRating}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setKnockoutRules((v) => !v)}
                aria-pressed={knockoutRules}
                className={`min-h-9 rounded-lg border px-2.5 py-1 text-left text-[11px] font-bold break-keep transition-colors duration-150 cursor-pointer ${
                  knockoutRules
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-line-strong text-slate-400 hover:bg-hover'
                }`}
              >
                {knockoutRules
                  ? '비기면 연장 · 승부차기'
                  : '비기면 90분에 끝'}
              </button>
              <button
                type="button"
                onClick={() => setStage('select_challenger')}
                className="btn-ghost min-h-9 px-2.5 py-1 text-[11px]"
              >
                내 팀 바꾸기
              </button>
            </div>
          </div>

          <MatchDayTacticsRoom
            opponent={oppMatchBundle.club}
            opponentRolePlan={opponentRolePlan}
            opponentRoster={oppMatchBundle.fullRoster}
            opponentSubtitle={`${activeOpponent.managerName} · 감독 OVR ${activeOpponent.managerRating} · ${activeOpponent.nickname}`}
            opponentManagerOverride={{
              name: activeOpponent.managerName,
              ovr: activeOpponent.managerRating,
              traitId: activeOpponent.managerTraitId,
            }}
            isHome
            headerBadge={
              isRankingOpponent
                ? activeOpponent.seasonLabel
                : `드림 매치 · ${activeOpponent.seasonLabel}`
            }
            headerAccent="ucl"
            activeTactic={activeTactic}
            defaultTactic={defaultTactic}
            formation={formation}
            starters={starters}
            bench={bench}
            chemistry={chemistry}
            managerTraitId={manager.traitId}
            playerTactics={orders.playerTactics ?? NOTHING_SET}
            roleFamiliarity={orders.roleFamiliarity}
            onSetPlayerIndividualRole={(playerId, roleId) => tellMen({ kind: 'role', playerId, roleId })}
            onSetFocalPoint={(focalPoint) => tellMen({ kind: 'focal', focalPoint })}
            onSetSetPieceTaker={(setPiece, playerId) => tellMen({ kind: 'set_piece', setPiece, playerId })}
            onSetSubstitutionPolicy={(patch) => tellMen({ kind: 'sub_policy', patch })}
            onResetPlayerTactics={() => tellMen({ kind: 'reset' })}
            teamStyleControl={{
              tweaks: orders.teamStyle,
              onSetAxis: (axis, level, tactic) => setStyleAxis(axis, level, tactic ?? activeTactic),
              onReset: resetStyle,
            }}
            onSelectTactic={setActiveTactic}
            onChangeFormation={handleChangeFormation}
            onSwapSquad={handleSwapSquad}
            onAutoOptimize={handleAutoOptimize}
            onInspectPlayer={(p, sub) =>
              setInspected({ player: p, slotSubPosition: sub })
            }
            onClickOpponentPlayerName={(playerId, ctx) => {
              if (ctx) {
                setInspected({
                  player: ctx.player,
                  slotSubPosition: ctx.slotSubPosition,
                  slotSynergy: ctx.slotSynergy,
                  managerTraitId: ctx.managerTraitId,
                  managerRating: ctx.managerRating,
                });
                return;
              }
              const found = allPlayerLookup.get(playerId);
              if (found) setInspected({ player: found });
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStartLiveDreamMatch}
                className="btn-primary min-h-11 gap-2 px-5 py-2.5 text-xs sm:text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>경기 진행 (2D 중계)</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateInstantDreamMatch}
                className="btn-ghost min-h-11 border-amber-400/50 px-4 py-2.5 text-xs sm:text-sm text-amber-200 hover:bg-amber-500/10"
              >
                <Zap className="h-4 w-4 text-amber-300" />
                <span>경기 스킵</span>
              </button>
            </div>
          </MatchDayTacticsRoom>

          {/* Opponent Full Bench Preview Strip */}
          <div className="rounded-lg border border-line bg-panel p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <h4 className="hud-title hud-title--gold text-xs">
                {activeOpponent.displayName} 벤치 ({oppMatchBundle.bench.length}명)
              </h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {oppMatchBundle.bench.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() =>
                    setInspected({
                      player: bp,
                      slotSynergy: null,
                      managerTraitId: activeOpponent.managerTraitId,
                      managerRating: activeOpponent.managerRating,
                    })
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-slate-200 transition-colors duration-150 hover:border-amber-400/50 hover:bg-hover hover:text-amber-200 cursor-pointer"
                >
                  <span className="rounded bg-slate-400/10 px-1 py-px font-mono text-[10px] font-bold text-slate-400">
                    {bp.mainPositions[0]}
                  </span>
                  <span className="font-bold">{bp.name}</span>
                  <span className="font-mono font-black tabular-nums text-amber-300">
                    {bp.ovr}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 5: Dream Match Post-Match Result & Detailed Report           */}
      {/* ================================================================= */}
      {stage === 'result' && matchResult && (
        <div className="space-y-4">
          {(() => {
            const ug = matchResult.homeGoals;
            const og = matchResult.awayGoals;
            const penalties = matchResult.extraTime?.penalties;
            const won = penalties ? penalties.winnerTeamId === USER_CLUB_ID : ug > og;
            const draw = !penalties && ug === og;
            return (
              <div
                className={`rounded-lg border p-5 text-center space-y-2 ${
                  won
                    ? 'border-emerald-400/50 bg-emerald-950/40'
                    : draw
                      ? 'border-amber-400/40 bg-amber-950/30'
                      : 'border-rose-500/40 bg-rose-950/35'
                }`}
              >
                <h2 className="text-xl sm:text-2xl font-black text-white break-keep">
                  {won
                    ? penalties
                      ? `승부차기 끝에 ${josa(activeOpponent.displayName, '을/를')} 이겼습니다`
                      : `${josa(activeOpponent.displayName, '을/를')} 이겼습니다`
                    : draw
                      ? `${josa(activeOpponent.displayName, '와/과')} 비겼습니다`
                      : penalties
                        ? `승부차기에서 ${activeOpponent.displayName}에 졌습니다`
                        : `${activeOpponent.displayName}에 졌습니다`}
                </h2>
                <p className="text-sm font-semibold text-slate-300 tabular-nums break-keep">
                  {userClub.name} {ug} - {og} {activeOpponent.displayName}
                  {matchResult.extraTime?.penalties &&
                    ` (승부차기 ${matchResult.extraTime.penalties.homePenGoals}-${matchResult.extraTime.penalties.awayPenGoals})`}
                  {!matchResult.extraTime?.penalties &&
                    matchResult.extraTime &&
                    ' (연장)'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMatchResult(null);
                      setStage('tactics_room');
                    }}
                    className="btn-primary min-h-9 px-4 py-2 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>다시 붙기</span>
                  </button>
                  {isRankingOpponent ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeDreamMatch();
                        openLegacyModal('global_top15');
                      }}
                      className="btn-ghost min-h-9 border-sky-400/45 px-4 py-2 text-xs text-sky-200 hover:bg-sky-500/10"
                    >
                      <Globe className="h-3.5 w-3.5 text-sky-300" />
                      <span>{activeOpponent.rankingBoardLabel} 목록</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMatchResult(null);
                          setStage('select_opponent');
                        }}
                        className="btn-ghost min-h-9 border-amber-400/45 px-4 py-2 text-xs text-amber-200 hover:bg-amber-500/10"
                      >
                        <Swords className="h-3.5 w-3.5 text-amber-300" />
                        <span>다른 상대 고르기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMatchResult(null);
                          setStage('draft_setup');
                        }}
                        className="btn-ghost min-h-9 border-sky-400/45 px-4 py-2 text-xs text-sky-200 hover:bg-sky-500/10"
                      >
                        <Wand2 className="h-3.5 w-3.5 text-sky-300" />
                        <span>새로 뽑아서 도전</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          <MatchReportPanel
            match={matchResult}
            clubsById={clubsById}
            headerLabel={`드림 매치 · vs ${
              clubsById[matchResult.homeTeamId === USER_CLUB_ID ? matchResult.awayTeamId : matchResult.homeTeamId]?.shortName ?? '상대'
            }`}
            onSelectPlayer={(playerId) => {
              const p = allPlayerLookup.get(playerId);
              if (p) setInspected({ player: p });
            }}
            onOpenDetail={(m) => setDetailMatch(m)}
          />
        </div>
      )}

      {/* Full 2D Live Broadcast Overlay (reusing 100% of main game engine & UI!) */}
      {liveHalftime && liveOverride && (
        <LiveMatchBroadcast clubsById={clubsById} override={liveOverride} />
      )}

      {/* Match Detail Modal */}
      {detailMatch && (
        <MatchDetailModal
          match={detailMatch}
          clubsById={clubsById}
          onSelectPlayer={(playerId) => {
            const p = allPlayerLookup.get(playerId);
            if (p) setInspected({ player: p });
          }}
          onClose={() => setDetailMatch(null)}
        />
      )}

      {/* Player Detail Modal (works for BOTH user squad & all historical/global opponents!) */}
      {inspected && (() => {
        const pid = inspected.player.id;
        const oppStarterIdx = oppMatchBundle.starters.findIndex((p) => p.id === pid);
        const isOppPlayer =
          oppStarterIdx >= 0 || oppMatchBundle.bench.some((p) => p.id === pid);
        const userChem = stage === 'draft' ? draftPreviewChem : chemistry;
        const userStarterIdx = starters.findIndex((p) => p?.id === pid);
        const isUserPlayer =
          userStarterIdx >= 0 || bench.some((p) => p?.id === pid);

        let resolvedSubPos = inspected.slotSubPosition;
        let resolvedSyn =
          inspected.slotSynergy !== undefined ? inspected.slotSynergy : null;
        let resolvedMgrTrait =
          inspected.managerTraitId !== undefined
            ? inspected.managerTraitId
            : null;
        let resolvedMgrRating = inspected.managerRating;

        if (inspected.managerTraitId === undefined) {
          if (isOppPlayer && !isUserPlayer) {
            resolvedMgrTrait = activeOpponent.managerTraitId;
            resolvedMgrRating = activeOpponent.managerRating;
            if (oppStarterIdx >= 0) {
              resolvedSubPos =
                resolvedSubPos ??
                FORMATIONS[oppMatchBundle.club.formation]?.slots[oppStarterIdx]
                  ?.subPosition;
              resolvedSyn =
                oppChemistry.slotSynergies?.[oppStarterIdx] ??
                Object.values(oppChemistry.slotSynergies).find(
                  (s) => s.playerId === pid,
                ) ??
                null;
            }
          } else {
            resolvedMgrTrait = manager.traitId;
            if (userStarterIdx >= 0) {
              resolvedSubPos =
                resolvedSubPos ??
                FORMATIONS[formation]?.slots[userStarterIdx]?.subPosition;
              resolvedSyn =
                userChem.slotSynergies?.[userStarterIdx] ??
                Object.values(userChem.slotSynergies).find(
                  (s) => s.playerId === pid,
                ) ??
                null;
            }
          }
        }

        return (
          <PlayerDetailModal
            player={inspected.player}
            slotSubPosition={resolvedSubPos}
            slotSynergy={resolvedSyn}
            managerTraitId={resolvedMgrTrait}
            managerRating={resolvedMgrRating}
            ignoreSeasonCondition
            onClose={() => setInspected(null)}
          />
        );
      })()}
    </div>
  );
}
