import { CheckCircle2, RotateCcw, TrendingUp, Trophy, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { FORMATIONS } from '../../data/formations';
import { compareScoreWithHistoricalTeams } from '../../data/historicalTeams';
import { getStoryNoUclReason, getStoryScenarioMeta } from '../../data/story/storyRegistry';
import {
  getBoardTarget,
  isTierRankingEligible,
  resolveDisplayTier,
  TIER_RANKING_NOTICE,
} from '../../engine/clubTierEngine';
import {
  computeMatchesOnlyAnalytics,
  computeSquadPlayerAnalytics,
  computeTeamSeasonAnalytics,
  mergePlayerStatsMaps,
} from '../../engine/analyticsEngine';
import {
  getSeasonTitleWinners,
  rankLeaderboardWithTies,
} from '../../engine/awardsEngine';
import {
  formatFfpScorePenaltyLabel,
  resolveFfpPenaltyTier,
} from '../../engine/budgetEngine';
import { didUserWinCup, getUserCupResultLabel } from '../../engine/cupEngine';
import { countUnreadMessages } from '../../engine/managerPhoneEngine';
import { getLeagueById, LEAGUES } from '../../engine/dataLoader';
import {
  buildCompactMatchHistory,
  computeUserSeasonManagerRating,
  HOF_AUTO_INDUCTION_MIN_SCORE,
  isFullFiveLeagueDraftPool,
  shownScoreDetail,
} from '../../engine/legacyEngine';
import { resolveEquippedCabinet, resolveShownRelics } from '../../engine/masteryEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { generateSeasonEndNewsFeed } from '../../engine/newsEngine';
import {
  ensureSeasonOddsHistories,
  ensureUclOddsHistories,
  getUclOddsStepInfo,
  resolveOpeningExpectedRank,
} from '../../engine/oddsEngine';
import { buildFiveLeagueUclQualifiers } from '../../engine/otherLeaguesEngine';
import { formatMainPositions } from '../../engine/positionEngine';
import {
  getUserRank,
  hasPlayerEarnedCompetitionTrophy,
  projectStatsMapForClub,
  selectSeasonTeamAce,
} from '../../engine/standingsEngine';
import { generateSoloSeasonTeamStory, groupScorerEntries } from '../../engine/teamStoryEngine';
import {
  buildLiveTrophyCabinet,
  collectSeasonTrophyItems,
} from '../../engine/trophyCabinetEngine';
import { didUserWinUcl, getUserUclResultLabel } from '../../engine/uclEngine';
import {
  filterInSeasonAcademyEvents,
  filterInSeasonYouthMatchEvents,
} from '../../engine/youthAcademyEngine';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  fetchGlobalTop15Rankings,
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
} from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import { collectSeasonBridgeStory } from '../../engine/dynastyChronicleEngine';
import { buildDynastyHallOfFameEntryFromState } from '../../store/dynastyReducerHelpers';
import { ClubTierBadge } from '../club/ClubTierBadge';
import { InfoHelpButton } from '../common/InfoHelpButton';
import type {
  BestXiEntry,
  Club,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
} from '../../types/league';
import type { Player } from '../../types/player';
import type { UclKnockoutTie } from '../../types/ucl';
import {
  computeSeasonMatchdayRevenue,
  findAnnouncedBuyout,
  shownBaseGateM,
} from '../../engine/offseasonEngine';
import { formatDecimal1, formatOddsMultiplier, formatOddsPct, formatSignedEuroM, keepDotsLeading, round1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import {
  buildPlayerCompetitionBreakdown,
  getPlayerNationalityMeta,
  resolveClubRoster,
  resolvePlayerById,
} from '../../utils/playerLookup';
import { ClubSquadModal } from '../common/ClubSquadModal';
import { ClubTag } from '../common/ClubTag';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import { LiveOddsGraphPanel } from '../common/LiveOddsGraphPanel';
import { MatchDetailModal } from '../common/MatchDetailModal';
import { NewsFeedPanel } from '../common/NewsFeedModal';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import {
  PITCH_CARD_CLASS,
  PITCH_NODE_CLASS,
  PITCH_OVR_CLASS,
  PitchCardExtraLine,
  PitchCardFoot,
  PitchCardName,
  PitchCardScore,
} from '../common/PitchCard';
import { PlayerNameButton } from '../common/PlayerNameButton';
import { pitchCardPoint, pitchMinHeightClass } from '../../utils/pitchCardLayout';
import { squadCardNames } from '../../utils/playerShortName';
import {
  type TeamArchiveHonorBadge,
  TeamSeasonArchiveTab,
} from '../common/TeamSeasonArchiveTab';
import {
  getSeenTrophyCount,
  markTrophiesSeen,
  TrophyCabinetModal,
} from '../common/TrophyCabinetView';
import { SeasonBridgeStoryModal } from '../dynasty/SeasonBridgeStoryModal';
import { DynastyArchiveDetailView } from '../legacy/DynastyArchiveDetailView';
import { GlobalTop15CelebrationModal } from '../legacy/GlobalTop15CelebrationModal';
import { StorySummaryCard } from '../story/StorySummaryCard';
import { ManagerPhoneSheet, type PhoneTarget } from '../phone/ManagerPhoneSheet';
import { PhoneButton } from '../phone/PhoneButton';
import { UclBracketTree } from '../ucl/UclBracketTree';
import { CupBracketView } from './CupBracketView';
import { CupChampionModal } from './CupChampionModal';
import {
  getLeagueTrophyDisplayName,
  LeagueFinaleBannerModal,
} from './LeagueFinaleBannerModal';
import {
  filterAwakenedMapToSeason,
  getThisSeasonAwakenedPlayers,
  isAwakeningRecordFromSeason,
} from '../../engine/awakeningEngine';
import { MonthlyAwardsHistoryCard } from './MonthlyAwardsHistoryCard';
import { StandingsTable } from './StandingsTable';
import { TeamAnalyticsTab } from './TeamAnalyticsTab';
import { ALL_ACHIEVEMENTS } from '../../data/achievements';
import { findStoredMatchReport } from '../../utils/tacticsReportMatch';
import { breakthroughLabel } from '../../utils/breakthroughLabel';
import { formatManagerTitle } from '../../utils/managerTitle';
import { josa } from '../../utils/josa';
import { historyVenueLabel } from '../../utils/matchVenue';

type SummaryMainTab =
  | 'overview'
  | 'my_team'
  | 'league'
  | 'cup'
  | 'ucl'
  | 'odds'
  | 'news'
  | 'history';
type AwardRankTab = 'goals' | 'assists' | 'cleanSheets' | 'rating';
type HistoryFilter = 'all' | 'league' | 'cup' | 'ucl';

/** Season headline when the club did not reach the Champions League: say what really happened. */
function getNonUclSeasonHeadline(params: {
  leagueName: string;
  finalRank: number;
  leagueSize: number;
  relegationSpots: number;
  /** cup name, only when we won it */
  wonCupName: string | null;
  boardTargetRank: number | null;
}): string {
  const { leagueName, finalRank, leagueSize, relegationSpots, wonCupName, boardTargetRank } = params;
  const lastSafeRank = leagueSize - relegationSpots;
  if (finalRank > lastSafeRank) {
    return wonCupName
      ? `${wonCupName} 우승, 리그는 ${finalRank}위로 강등`
      : `${finalRank}위, ${leagueName}에서 강등`;
  }
  if (wonCupName) return `${wonCupName} 우승, 리그는 ${finalRank}위`;
  if (boardTargetRank !== null && finalRank <= boardTargetRank) {
    return `리그 ${finalRank}위, 이사회 목표 달성`;
  }
  if (finalRank > lastSafeRank - 3) return `리그 ${finalRank}위로 잔류`;
  return `리그 ${finalRank}위로 시즌을 마쳤습니다`;
}

function BestXiPitchCard({
  title,
  entries,
  accentLabel,
  onSelectPlayer,
}: {
  title: string;
  entries: BestXiEntry[];
  accentLabel?: string;
  onSelectPlayer?: (stats: PlayerSeasonStats) => void;
}) {
  const slots = FORMATIONS['4-3-3'].slots;
  const cardName = squadCardNames(entries.map((e) => e.stats.playerName));
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="hud-title hud-title--gold text-xs">
          {title}
        </div>
        <span className="shrink-0 whitespace-nowrap text-[11px] text-emerald-300">
          {accentLabel ?? '초록은 내 팀 선수'}
        </span>
      </div>

      <div className="isolate @container w-full">
      <div className={`pitch-surface relative aspect-[4/4.6] w-full overflow-hidden rounded-lg border border-line ${pitchMinHeightClass(1)}`}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="1.5"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="0.55"
          />
          <line
            x1="4"
            y1="50"
            x2="96"
            y2="50"
            stroke="rgba(255,255,255,0.13)"
            strokeWidth="0.45"
          />
          <circle
            cx="50"
            cy="50"
            r="11"
            fill="none"
            stroke="rgba(255,255,255,0.13)"
            strokeWidth="0.45"
          />
        </svg>

        {entries.map((entry) => {
          const slot = slots[entry.slotIndex];
          if (!slot) return null;
          const isMine = entry.stats.isUserTeam;
          const point = pitchCardPoint('4-3-3', entry.slotIndex);
          return (
            <div
              key={`${entry.slotIndex}-${entry.stats.playerId}`}
              title={`${entry.stats.playerName} (${entry.stats.teamName})`}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              className={PITCH_NODE_CLASS}
            >
              <div
                className={`${PITCH_CARD_CLASS} ${
                  isMine
                    ? 'bg-emerald-950/95 border border-emerald-400 ring-1 ring-emerald-400'
                    : 'bg-raised/95 border border-slate-600/80'
                }`}
              >
                <PitchCardScore>
                  <span className={`${PITCH_OVR_CLASS} ${isMine ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {entry.stats.avgRating.toFixed(1)}
                  </span>
                  <span
                    className="my-1 h-1.5 w-1.5 rounded-full ring-1 ring-white/30"
                    style={{ backgroundColor: entry.stats.teamPrimaryColor }}
                  />
                  <span className={`text-[11px] font-bold leading-[15px] ${isMine ? 'text-emerald-200' : 'text-slate-300'}`}>
                    {isMine ? '내 팀' : entry.stats.teamShortName}
                  </span>
                </PitchCardScore>
                <PitchCardName name={entry.stats.playerName} label={cardName(entry.stats.playerName)} />
                <PitchCardExtraLine>
                  <span className="text-slate-400">
                    {entry.stats.position === 'GK' ||
                    entry.stats.position === 'DF'
                      ? `${entry.stats.cleanSheets}CS · ${entry.stats.goals}G`
                      : `${entry.stats.goals}G ${entry.stats.assists}A`}
                  </span>
                </PitchCardExtraLine>
                <PitchCardFoot label={entry.slotLabel} />
                {onSelectPlayer && (
                  <button
                    type="button"
                    aria-label={`${entry.stats.playerName} 기록 보기`}
                    onClick={() => onSelectPlayer(entry.stats)}
                    className="absolute inset-0 rounded-lg cursor-pointer transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}

export function SeasonSummary() {
  const {
    state,
    legacyState,
    chemistry,
    ratings,
    enterUclMode,
    skipUclToFinalSummary,
    setLegacyModalOpen,
    openLegacyModal,
    globalTop15Celebration,
    dismissGlobalTop15Celebration,
    lastGlobalSubmitResult,
    lastDynastySubmitResult,
    globalRankingsVersion,
    archiveCurrentSeasonNow,
    enterDynastyOffseason,
    markCupCelebrated,
    dismissLeagueFinaleBanner,
    activeBlockingModal,
    setBlockingModalFlags,
    resetGame,
  } = useGame();
  const [mainTab, setMainTab] = useState<SummaryMainTab>('overview');
  const [confirmNewCareer, setConfirmNewCareer] = useState(false);
  const [askHofRegister, setAskHofRegister] = useState(false);
  const [oddsDefaultUclCategory, setOddsDefaultUclCategory] = useState<'title' | 'mvp'>('title');
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const summaryTabs = useMemo<readonly SummaryMainTab[]>(
    () =>
      state.storyMode
        ? ['overview', 'my_team', 'league', 'cup', 'ucl', 'odds', 'history']
        : ['overview', 'my_team', 'league', 'cup', 'ucl', 'odds', 'news', 'history'],
    [state.storyMode],
  );
  const [rankTab, setRankTab] = useState<AwardRankTab>('goals');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [summaryLeagueId, setSummaryLeagueId] = useState<LeagueId | null>(null);
  const [globalCutoffInfo, setGlobalCutoffInfo] = useState<{
    cutoffScore: number | null;
    totalCount: number;
  } | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<{
    playerId: string;
    fallbackStats?: PlayerSeasonStats | null;
  } | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<MatchResult | null>(null);
  const [inspectedTie, setInspectedTie] = useState<UclKnockoutTie | null>(null);
  const [inspectedClub, setInspectedClub] = useState<{
    club: Club;
    leagueId?: LeagueId;
  } | null>(null);
  const [trophyCabinetOpen, setTrophyCabinetOpen] = useState(false);
  const trophySeenKey = `${state.dynasty?.dynastyRunId ?? state.userClub.name}_${state.season?.leagueId ?? 'lg'}`;
  const [seenTrophyCount, setSeenTrophyCount] = useState<number>(() =>
    getSeenTrophyCount(trophySeenKey),
  );
  const [bridgeStoryOpen, setBridgeStoryOpen] = useState(false);
  const [phoneTarget, setPhoneTarget] = useState<PhoneTarget | null>(null);
  // stays until the screen is left once it was used, or the row would jump when the last text has been read
  const [phoneUsed, setPhoneUsed] = useState(false);
  const season = state.season;

  const summarySwipeHandlers = useTabSwipeAndKeys({
    tabs: summaryTabs,
    activeTab: mainTab,
    onChangeTab: setMainTab,
    enabled:
      activeBlockingModal === null &&
      !inspectedPlayer &&
      !inspectedMatch &&
      !inspectedTie &&
      !inspectedClub &&
      !trophyCabinetOpen &&
      !askHofRegister &&
      !bridgeStoryOpen,
    containerRef: summaryRef,
  });
  const currentSeasonNumber =
    season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;

  useEffect(() => {
    if (
      !isSupabaseConfigured ||
      !season?.ucl?.completed ||
      state.storyMode ||
      currentSeasonNumber !== 1
    ) {
      return;
    }
    let cancelled = false;
    void fetchGlobalTop15Rankings().then((res) => {
      if (cancelled || !res.ok) return;
      setGlobalCutoffInfo({
        cutoffScore: res.cutoffScore,
        totalCount: res.entries.length,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [
    season?.ucl?.completed,
    globalRankingsVersion,
    state.storyMode,
    currentSeasonNumber,
  ]);

  const openPlayerById = (
    playerId: string,
    fallbackStats?: PlayerSeasonStats | null,
  ) => {
    setInspectedPlayer({ playerId, fallbackStats: fallbackStats ?? null });
  };

  const clubsById = useMemo(() => {
    const map: Record<string, Club> = {};
    if (season) {
      for (const c of season.clubs) map[c.id] = c;
    }
    return map;
  }, [season]);

  const uclClubsById = useMemo(() => {
    const map: Record<string, Club> = { ...clubsById };
    if (season?.ucl) {
      for (const c of season.ucl.clubs) map[c.id] = c;
    }
    return map;
  }, [season, clubsById]);

  const allKnownClubs = useMemo(
    () => Object.values(uclClubsById),
    [uclClubsById],
  );

  const combinedStatsMap = useMemo(() => {
    if (!season) return {};
    return mergePlayerStatsMaps(
      season.allPlayerStats,
      season.cupPlayerStats,
      season.uclPlayerStats,
    );
  }, [season]);

  // Ballon d'Or & World Best XI are ONLY awarded ONCE after League + Cup + UCL are ALL complete.
  const uclCompleted = Boolean(season?.ucl?.completed);
  // v12.72.0: UCL이 없는 스토리 시나리오(레스터·레버쿠젠)는 리그 종료 시점에 시즌 시상을 연다.
  const storyNoUclAwards = Boolean(state.storyMode && !state.storyMode.hasUcl);
  const globalAwards =
    uclCompleted || storyNoUclAwards ? (season?.globalAwards ?? null) : null;

  const leagueRankForAnalytics = season
    ? getUserRank(season.standings, USER_CLUB_ID)
    : 1;

  const pureLeaguePoints = useMemo(() => {
    if (!season) return 0;
    return (
      season.standings.find((r) => r.teamId === USER_CLUB_ID || r.isUser)
        ?.points ?? 0
    );
  }, [season]);

  const combinedTeamAnalytics = useMemo(() => {
    if (!season) return null;
    return computeMatchesOnlyAnalytics({
      matches: [
        ...season.userMatchHistory,
        ...season.userCupMatchHistory,
        ...season.userUclMatchHistory,
      ],
      clubs: allKnownClubs,
      userClubId: USER_CLUB_ID,
      finalRank: leagueRankForAnalytics,
      rankLabel: `리그 ${leagueRankForAnalytics}위`,
      competitionScope: 'combined',
      leaguePoints: pureLeaguePoints,
      cupTriggerRounds: season.cup?.triggerRounds,
    });
  }, [season, allKnownClubs, leagueRankForAnalytics, pureLeaguePoints]);

  const leagueTeamAnalytics = useMemo(() => {
    if (!season) return null;
    return computeTeamSeasonAnalytics({
      standings: season.standings,
      userMatchHistory: season.userMatchHistory,
      clubs: season.clubs,
      userClubId: USER_CLUB_ID,
    });
  }, [season]);

  const cupTeamAnalytics = useMemo(() => {
    if (!season) return null;
    return computeMatchesOnlyAnalytics({
      matches: season.userCupMatchHistory,
      clubs: season.clubs,
      userClubId: USER_CLUB_ID,
      finalRank: leagueRankForAnalytics,
      rankLabel: getUserCupResultLabel(season.cup, USER_CLUB_ID),
      competitionScope: 'cup',
      cupTriggerRounds: season.cup?.triggerRounds,
    });
  }, [season, leagueRankForAnalytics]);

  const uclTeamAnalytics = useMemo(() => {
    if (!season) return null;
    return computeMatchesOnlyAnalytics({
      matches: season.userUclMatchHistory,
      clubs: allKnownClubs,
      userClubId: USER_CLUB_ID,
      finalRank: leagueRankForAnalytics,
      rankLabel: getUserUclResultLabel(season.ucl, USER_CLUB_ID),
      competitionScope: 'ucl',
    });
  }, [season, allKnownClubs, leagueRankForAnalytics]);

  const combinedSquadRows = useMemo(() => {
    if (!season) return [];
    return computeSquadPlayerAnalytics({
      starters: state.starters,
      bench: state.bench,
      allPlayerStats: combinedStatsMap,
    });
  }, [season, state.starters, state.bench, combinedStatsMap]);

  const leagueSquadRows = useMemo(() => {
    if (!season) return [];
    return computeSquadPlayerAnalytics({
      starters: state.starters,
      bench: state.bench,
      allPlayerStats: season.allPlayerStats,
    });
  }, [season, state.starters, state.bench]);

  const cupSquadRows = useMemo(() => {
    if (!season) return [];
    return computeSquadPlayerAnalytics({
      starters: state.starters,
      bench: state.bench,
      allPlayerStats: season.cupPlayerStats,
    });
  }, [season, state.starters, state.bench]);

  const uclSquadRows = useMemo(() => {
    if (!season) return [];
    return computeSquadPlayerAnalytics({
      starters: state.starters,
      bench: state.bench,
      allPlayerStats: season.uclPlayerStats,
    });
  }, [season, state.starters, state.bench]);

  const fullMatchEntries = useMemo(() => {
    if (!season) return [];
    const clubNameById: Record<string, string> = {};
    for (const c of allKnownClubs) clubNameById[c.id] = c.name;
    const summaries = buildCompactMatchHistory({
      leagueMatches: season.userMatchHistory,
      cupMatches: season.userCupMatchHistory,
      uclMatches: season.userUclMatchHistory,
      clubNameById,
    });
    const raws: MatchResult[] = [
      ...season.userMatchHistory,
      ...season.userCupMatchHistory,
      ...season.userUclMatchHistory,
    ];
    return summaries.map((summary, idx) => ({
      summary,
      raw: raws[idx] ?? null,
    }));
  }, [season, allKnownClubs]);

  const uclLeaders = useMemo(() => {
    if (!season) return { scorers: [], assisters: [], ratings: [] };
    const list = Object.values(season.uclPlayerStats).filter(
      (s) => s.appearances > 0,
    );
    return {
      scorers: [...list]
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 8),
      assisters: [...list]
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
        .slice(0, 8),
      ratings: [...list]
        .filter((s) => s.appearances >= 2)
        .sort((a, b) => b.avgRating - a.avgRating || b.goals - a.goals)
        .slice(0, 8),
    };
  }, [season]);

  const liveTrophyItems = useMemo(() => buildLiveTrophyCabinet(state), [state]);
  const thisSeasonTrophies = useMemo(
    () => collectSeasonTrophyItems(state),
    [state],
  );
  // v11.3.0: only players who newly awakened THIS season (earlier-season awakeners keep their boost
  // and ember frame but are franchise stars, not this season's harvest)
  const thisSeasonAwakenedIds = useMemo(() => {
    const ids = new Set<string>(
      Object.keys(filterAwakenedMapToSeason(season?.awakenedPlayers, currentSeasonNumber)),
    );
    for (const p of getThisSeasonAwakenedPlayers(
      [...state.starters, ...state.bench],
      currentSeasonNumber,
    )) {
      ids.add(p.id);
    }
    // A stamped record on the player always wins over the season map
    for (const p of [...state.starters, ...state.bench]) {
      if (p?.awakening && !isAwakeningRecordFromSeason(p.awakening, currentSeasonNumber)) {
        ids.delete(p.id);
      }
    }
    return Array.from(ids);
  }, [season?.awakenedPlayers, currentSeasonNumber, state.starters, state.bench]);

  const starterOvr = starterAverageOvr(state.starters);
  const seasonEndNewsFeed = useMemo(() => {
    if (!season || state.storyMode) return undefined;
    const lg = getLeagueById(season.leagueId);
    const rank = getUserRank(season.standings, USER_CLUB_ID);
    const row = season.standings[rank - 1];
    const secondRow = season.standings[1];
    const runnerUpGap =
      rank === 1 && row && secondRow
        ? Math.max(0, row.points - secondRow.points)
        : 4;
    const cupWonNow = didUserWinCup(season.cup, USER_CLUB_ID);
    const uclWonNow = didUserWinUcl(season.ucl, USER_CLUB_ID);
    const uclRunnerUpNow = Boolean(
      season.ucl?.completed &&
        !uclWonNow &&
        getUserUclResultLabel(season.ucl, USER_CLUB_ID) === '준우승',
    );
    const isTrebleNow = rank === 1 && cupWonNow && uclWonNow;
    const isDoubleNow =
      !isTrebleNow &&
      ((rank === 1 && cupWonNow) ||
        (rank === 1 && uclWonNow) ||
        (cupWonNow && uclWonNow));
    const priorSnaps = (state.dynasty?.seasonSnapshots ?? []).filter(
      (s) => s.seasonNumber < currentSeasonNumber,
    );
    const priorLeagueTitles = priorSnaps.filter((s) => s.isLeagueChampion).length;
    const priorUclTitles = priorSnaps.filter((s) => s.uclWon).length;
    const ga = season.ucl?.completed ? (season.globalAwards ?? null) : null;
    const aw = season.awards;
    // v12.59.0 shared titles: the user's co-winner leads the news line
    const bootTitle = getSeasonTitleWinners(aw, 'golden_boot');
    const bootTitleLead = bootTitle.winners.find((w) => w.isUserTeam) ?? bootTitle.winners[0];
    const playmakerTitle = getSeasonTitleWinners(aw, 'playmaker');
    const playmakerTitleLead =
      playmakerTitle.winners.find((w) => w.isUserTeam) ?? playmakerTitle.winners[0];
    const bestDef =
      aw?.bestDefender ??
      aw?.bestXi.find((x) => x.stats.position === 'DF')?.stats ??
      null;
    const worldBestXiUserCount = ga
      ? ga.worldBestXi.filter((x) => x.stats.isUserTeam).length
      : 0;

    let relegationBuyoutSpoiler: {
      clubName: string;
      clubColor?: string;
      playerName: string;
      playerId?: string;
      playerOvr: number;
      playerPosition?: Player['position'];
      buyoutFeeM: number;
    } | null = null;
    if (!state.storyMode && currentSeasonNumber < 3) {
      const ownedIds = new Set(
        [...state.starters, ...state.bench]
          .filter((p): p is Player => p !== null)
          .map((p) => p.id),
      );
      // v12.91.0: the offseason works out the same buyout and keeps it, so the fee in the article is the one on sale
      const leadBuyout = findAnnouncedBuyout({ season, ownedPlayerIds: ownedIds });
      if (leadBuyout) {
        relegationBuyoutSpoiler = {
          clubName: leadBuyout.club.name,
          clubColor: leadBuyout.club.primaryColor,
          playerName: leadBuyout.player.name,
          playerId: leadBuyout.player.id,
          playerOvr: leadBuyout.player.ovr,
          playerPosition: leadBuyout.player.position,
          buyoutFeeM: leadBuyout.buyoutFeeM,
        };
      }
    }

    return generateSeasonEndNewsFeed({
      prevFeed: season.newsFeed,
      stage: season.ucl?.completed ? 'season_final' : 'league_end',
      seasonNumber: currentSeasonNumber,
      leagueId: season.leagueId,
      leagueKoreanName: lg.koreanName,
      userClubName: state.userClub.name,
      userClubPrimaryColor: state.userClub.primaryColor,
      managerName: state.manager.name,
      finalLeagueRank: rank,
      leagueSize: season.standings.length || 20,
      leaguePoints: row?.points ?? 0,
      runnerUpGap,
      leagueLosses: row?.lost ?? 0,
      teamAvgOvr: starterOvr,
      cupName: season.cup?.meta.koreanName ?? '자국 컵',
      cupWon: cupWonNow,
      uclParticipated: Boolean(season.ucl?.userParticipated),
      uclWon: uclWonNow,
      uclRunnerUp: uclRunnerUpNow,
      isTreble: isTrebleNow,
      isDouble: isDoubleNow,
      priorLeagueTitles,
      priorUclTitles,
      starters: state.starters,
      bench: state.bench,
      combinedStats: combinedStatsMap,
      thisSeasonAwakenedIds,
      recentUserTrades: season.transferMarket?.history ?? [],
      ballonDorWinner: ga?.ballonDorWinner
        ? {
            playerName: ga.ballonDorWinner.stats.playerName,
            isUser: ga.ballonDorWinner.stats.isUserTeam,
            goals: ga.ballonDorWinner.stats.goals,
            assists: ga.ballonDorWinner.stats.assists,
            avgRating: ga.ballonDorWinner.stats.avgRating,
          }
        : null,
      leagueMvp: aw?.poty
        ? {
            playerName: aw.poty.playerName,
            isUser: aw.poty.isUserTeam,
            goals: aw.poty.goals,
            assists: aw.poty.assists,
            avgRating: aw.poty.avgRating,
          }
        : null,
      topScorer: bootTitleLead
        ? {
            playerName: bootTitleLead.playerName,
            isUser: bootTitleLead.isUserTeam,
            goals: bootTitleLead.goals,
            shared: bootTitle.shared,
          }
        : null,
      topAssister: playmakerTitleLead
        ? {
            playerName: playmakerTitleLead.playerName,
            isUser: playmakerTitleLead.isUserTeam,
            assists: playmakerTitleLead.assists,
            shared: playmakerTitle.shared,
          }
        : null,
      bestDefender: bestDef
        ? {
            playerName: bestDef.playerName,
            isUser: bestDef.isUserTeam,
            cleanSheets: bestDef.cleanSheets,
            avgRating: bestDef.avgRating,
          }
        : null,
      worldBestXiUserCount,
      relegationBuyoutSpoiler,
    });
  }, [
    season,
    state.storyMode,
    state.dynasty?.seasonSnapshots,
    state.userClub.name,
    state.userClub.primaryColor,
    state.manager.name,
    state.starters,
    state.bench,
    currentSeasonNumber,
    starterOvr,
    combinedStatsMap,
    thisSeasonAwakenedIds,
  ]);

  const leagueOddsHistories = useMemo(() => {
    if (!season) return { titleOddsHistory: [], mvpOddsHistory: [] };
    return ensureSeasonOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
    });
  }, [season, state.starters, state.bench]);

  const uclOddsHistories = useMemo(() => {
    if (!season?.ucl) return { uclTitleOddsHistory: [], ballonDorOddsHistory: [] };
    return ensureUclOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
    });
  }, [season, state.starters, state.bench]);

  if (!season || !combinedTeamAnalytics || !leagueTeamAnalytics) return null;

  const league = getLeagueById(season.leagueId);
  const lastRound = season.fixtures.find(
    (f) => f.round === season.totalRounds && (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
  );
  const iWasHome = lastRound?.homeTeamId === USER_CLUB_ID;
  // a save keeps the score of a played fixture without its record
  const lastScore = lastRound?.result ? [lastRound.result.homeGoals, lastRound.result.awayGoals] : lastRound?.score;
  const lastLeagueMatch =
    lastRound && lastScore
      ? {
          opponent: clubsById[iWasHome ? lastRound.awayTeamId : lastRound.homeTeamId]?.name ?? '상대',
          mine: lastScore[iWasHome ? 0 : 1],
          theirs: lastScore[iWasHome ? 1 : 0],
        }
      : null;
  const viewedLeagueId: LeagueId = summaryLeagueId ?? season.leagueId;
  const viewedLeagueMeta = getLeagueById(viewedLeagueId);
  const isViewingUserLeague = viewedLeagueId === season.leagueId;
  const viewedBgLeague = !isViewingUserLeague
    ? season.otherLeagues?.[viewedLeagueId]
    : undefined;
  const viewedClubsById: Record<string, Club> = isViewingUserLeague
    ? clubsById
    : Object.fromEntries(
        (viewedBgLeague?.clubs ?? viewedLeagueMeta.clubs).map((c) => [c.id, c]),
      );
  const viewedStandings = isViewingUserLeague
    ? season.standings
    : viewedBgLeague?.standings ?? [];

  const viewedBgTopScorers: PlayerSeasonStats[] = !isViewingUserLeague
    ? Object.values(viewedBgLeague?.playerStats ?? {})
        .filter((s) => s.appearances > 0 && s.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 6)
    : [];
  const viewedBgTopAssisters: PlayerSeasonStats[] = !isViewingUserLeague
    ? Object.values(viewedBgLeague?.playerStats ?? {})
        .filter((s) => s.appearances > 0 && s.assists > 0)
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
        .slice(0, 6)
    : [];
  const viewedBgTopRatings: PlayerSeasonStats[] = !isViewingUserLeague
    ? Object.values(viewedBgLeague?.playerStats ?? {})
        .filter((s) => s.appearances >= Math.max(10, Math.floor(viewedLeagueMeta.totalRounds * 0.45)))
        .sort((a, b) => b.avgRating - a.avgRating || b.goals - a.goals)
        .slice(0, 6)
    : [];

  const uclQualifiedByLeague =
    season.uclQualifiedSummary ??
    state.phase2Handoff?.uclQualifiedByLeague ??
    buildFiveLeagueUclQualifiers({
      userLeagueId: season.leagueId,
      userLeagueClubs: season.clubs,
      userLeagueStandings: season.standings,
      otherLeagues: season.otherLeagues,
    });

  const isStoryMode = Boolean(state.storyMode);
  const storyNoUclReason =
    isStoryMode && !state.storyMode?.hasUcl
      ? getStoryNoUclReason(state.storyMode?.scenarioId)
      : null;
  const finalRank = getUserRank(season.standings, USER_CLUB_ID);
  const userRow = season.standings[finalRank - 1];
  const fourthRow = season.standings[3];
  const qualifiedForUcl = isStoryMode
    ? Boolean(state.storyMode?.hasUcl)
    : finalRank <= 4;
  const canStartUcl = qualifiedForUcl && !season.ucl;
  const wonCup = didUserWinCup(season.cup, USER_CLUB_ID);
  const wonUcl = didUserWinUcl(season.ucl, USER_CLUB_ID);
  const isTreble = finalRank === 1 && wonCup && wonUcl;
  const awards = season.awards;
  const score = season.seasonScore;

  const activeLeaderboard: PlayerSeasonStats[] = awards
    ? rankTab === 'goals'
      ? awards.topScorers
      : rankTab === 'assists'
        ? awards.topAssisters
        : rankTab === 'cleanSheets'
          ? awards.topCleanSheets
          : awards.topRatings
    : [];
  // v12.59.0 level counts share a rank (1, 1, 3 ...); everyone level on the top count shares the title
  const leaderboardCountOf = (st: PlayerSeasonStats): number =>
    rankTab === 'goals'
      ? st.goals
      : rankTab === 'assists'
        ? st.assists
        : rankTab === 'cleanSheets'
          ? st.cleanSheets
          : Math.round(st.avgRating * 100);
  const leaderboardRanks = rankLeaderboardWithTies(activeLeaderboard, leaderboardCountOf);
  const leaderboardTitle =
    rankTab === 'goals'
      ? getSeasonTitleWinners(awards, 'golden_boot')
      : rankTab === 'assists'
        ? getSeasonTitleWinners(awards, 'playmaker')
        : null;
  const leaderboardSharedIds = new Set(
    leaderboardTitle?.shared ? leaderboardTitle.winners.map((w) => `${w.teamId}-${w.playerId}`) : [],
  );

  const filteredHistory = fullMatchEntries.filter(
    (entry) =>
      historyFilter === 'all' || entry.summary.competition === historyFilter,
  );

  const ffpPenaltyPoints = score?.ffpPenaltyPoints ?? 0;

  return (
    <div
      ref={summaryRef}
      {...summarySwipeHandlers}
      className="mx-auto max-w-6xl px-4 py-6 space-y-5"
    >
      {isStoryMode && <StorySummaryCard />}
      {/* Domestic Cup Victory Pixel Trophy Celebration (gated by single active blocking modal queue) */}
      {activeBlockingModal === 'cup_champion' && season.cup && (
        <CupChampionModal
          key={`summary-cup-champion-${season.seasonNumber ?? 1}-${season.leagueId}`}
          cup={season.cup}
          leagueId={season.leagueId}
          userClub={state.userClub}
          managerName={state.manager.name}
          managerAvatar={state.manager.avatar}
          clubsById={clubsById}
          onClose={markCupCelebrated}
        />
      )}

      {/* Regular League Final Round Result Popup Banner */}
      {activeBlockingModal === 'league_finale' && userRow && (
        <LeagueFinaleBannerModal
          key={`league-finale-${season.seasonNumber ?? 1}-${season.leagueId}`}
          leagueId={season.leagueId}
          leagueName={league.koreanName}
          totalRounds={season.totalRounds}
          totalTeams={season.standings.length}
          uclSpots={league.uclSpots}
          relegationSpots={league.relegationSpots}
          userClub={state.userClub}
          userStanding={userRow}
          finalRank={finalRank}
          lastMatch={lastLeagueMatch}
          canEnterUcl={canStartUcl}
          storyNoUclReason={storyNoUclReason}
          storyUclLabel={isStoryMode ? (state.storyMode?.uclLabel ?? 'UCL 16강') : null}
          onEnterUcl={enterUclMode}
          onClose={() => {
            dismissLeagueFinaleBanner();
            setBlockingModalFlags({ leagueFinaleBannerManualOpen: false });
          }}
        />
      )}

      {/* Global Daily/Weekly Ranking Induction Celebration Modal */}
      {activeBlockingModal === 'global_top15_celebration' &&
        globalTop15Celebration && (
          <GlobalTop15CelebrationModal
            key={`global-top15-${globalTop15Celebration.rank}`}
            payload={globalTop15Celebration}
            onViewRankings={() => {
              dismissGlobalTop15Celebration();
              openLegacyModal('global_top15');
            }}
            onClose={dismissGlobalTop15Celebration}
          />
        )}

      {/* Main Season Result Hero */}
      <section className="rounded-lg border border-line bg-panel p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-300">
                {finalRank === 1
                  ? `${league.koreanName} 우승`
                  : `${league.koreanName} 최종 ${finalRank}위`}
              </span>
              {season.cup && (
                <span className="rounded-md border border-line bg-slate-400/7 px-2.5 py-1 text-xs font-semibold text-slate-200">
                  {season.cup.meta.koreanName}{' '}
                  {getUserCupResultLabel(season.cup, USER_CLUB_ID)}
                </span>
              )}
              {season.ucl && (
                <span className="rounded-md border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300">
                  UCL {getUserUclResultLabel(season.ucl, USER_CLUB_ID)}
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setBlockingModalFlags({ leagueFinaleBannerManualOpen: true })
                }
                className="btn-ghost min-h-9 px-3 text-xs hover:border-emerald-400/50 hover:text-emerald-300"
              >
                리그 결과 다시 보기
              </button>
            </div>

            <h1 className="font-display break-keep text-3xl sm:text-4xl font-bold text-white">
              {isTreble
                ? '리그, 컵, 챔피언스리그. 트레블입니다'
                : wonUcl
                  ? finalRank === 1 || wonCup
                    ? '챔피언스리그까지, 두 대회 우승'
                    : '챔피언스리그 우승'
                  : canStartUcl
                    ? finalRank === 1 && wonCup
                      ? '트레블까지 챔피언스리그 하나 남았습니다'
                      : finalRank === 1 || wonCup
                        ? '두 번째 트로피는 챔피언스리그에서'
                        : `리그 ${finalRank}위, 이제 챔피언스리그입니다`
                    : storyNoUclReason
                      ? finalRank === 1 && wonCup
                        ? `${josa(league.koreanName, '과/와')} ${season.cup?.meta.koreanName ?? '자국 컵'}, 둘 다 우승`
                        : finalRank === 1
                          ? `${league.koreanName} 우승`
                          : wonCup
                            ? `${season.cup?.meta.koreanName ?? '자국 컵'} 우승으로 시즌을 마쳤습니다`
                            : `${league.koreanName} ${finalRank}위로 시즌을 마쳤습니다`
                      : qualifiedForUcl
                        ? (() => {
                            // v12.88 name the season's best results instead of a flat line
                            const leaguePart =
                              finalRank === 1 ? `${league.koreanName} 챔피언` : `${league.koreanName} ${finalRank}위`;
                            const uclLabel = season.ucl ? getUserUclResultLabel(season.ucl, USER_CLUB_ID) : null;
                            const uclPart = uclLabel && uclLabel !== '미진출' && uclLabel !== '진행 중' ? ` · UCL ${uclLabel}` : '';
                            const cupPart = wonCup ? ` · ${season.cup?.meta.koreanName ?? '자국 컵'} 우승` : '';
                            const line = `${leaguePart}${cupPart}${uclPart}`;
                            return keepDotsLeading(`${josa(line, '으로/로')} 시즌 마무리`);
                          })()
                        : getNonUclSeasonHeadline({
                            leagueName: league.koreanName,
                            finalRank,
                            leagueSize: season.standings.length,
                            relegationSpots: league.relegationSpots,
                            wonCupName: wonCup ? (season.cup?.meta.koreanName ?? '자국 컵') : null,
                            boardTargetRank: state.clubTier
                              ? getBoardTarget(state.clubTier, season.leagueId).rank
                              : null,
                          })}
            </h1>

            <p className="max-w-xl break-keep text-sm tabular-nums text-slate-300 leading-relaxed">
              <strong className="text-white">{state.userClub.name}</strong> (
              {formatManagerTitle(state.manager.name)}) · {season.totalRounds}R 최종{' '}
              <strong className="text-emerald-300">
                {userRow.points}점 ({userRow.won}승 {userRow.drawn}무{'\u00A0'}
                {userRow.lost}패, 득실{'\u00A0'}
                {userRow.goalDifference >= 0
                  ? `+${userRow.goalDifference}`
                  : userRow.goalDifference}
                )
              </strong>
              {!qualifiedForUcl && !storyNoUclReason && fourthRow && (
                <span className="text-slate-400">
                  {' '}
                  · 4위 {josa(fourthRow.teamName, '와/과')}{' '}
                  {fourthRow.points > userRow.points
                    ? `${fourthRow.points - userRow.points}점 차`
                    : '승점 동률'}
                </span>
              )}
            </p>

            {storyNoUclReason && (
              <p
                id="story-no-ucl-reason-note"
                className="break-keep border-l-2 border-sky-400/60 pl-2.5 text-xs font-semibold text-sky-200"
              >
                {storyNoUclReason}
              </p>
            )}

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {canStartUcl && (
                <button
                  id="enter-ucl-mode-btn"
                  type="button"
                  onClick={enterUclMode}
                  className="btn-primary whitespace-normal break-keep px-5 py-2.5 text-sm"
                >
                  {isStoryMode
                    ? `${state.storyMode?.uclLabel ?? 'UCL 16강'} 도전하기`
                    : '챔피언스리그 도전하기'}
                </button>
              )}

              {!isStoryMode && canStartUcl && !season.legacyArchived && (
                <button
                  type="button"
                  onClick={skipUclToFinalSummary}
                  className="btn-ghost px-4 py-2.5 text-xs hover:border-amber-400/50 hover:text-amber-300"
                >
                  UCL 자동진행 · 최종 결산
                </button>
              )}

              {!isStoryMode &&
                (season.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1) === 1 &&
                (season.legacyArchived ? (
                  <button
                    type="button"
                    onClick={() => setLegacyModalOpen(true)}
                    className="btn-ghost border-amber-400/45 px-4 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    명예의 전당에 등록됨 · 보기 →
                  </button>
                ) : !canStartUcl && Boolean(season.ucl?.completed) ? (
                  <button
                    id="manual-hof-register-btn"
                    type="button"
                    onClick={archiveCurrentSeasonNow}
                    title={`자동 등록 기준(${HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()}점)에 못 미쳐도 직접 올릴 수 있습니다`}
                    className="btn-ghost border-amber-400/45 px-4 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10"
                  >
                    명예의 전당 수동 등록
                  </button>
                ) : null)}

              {/* v11.1.0: 3-Season Dynasty Continuation CTA -> opens SeasonBridgeStoryModal first */}
              {!isStoryMode &&
                !canStartUcl &&
                Boolean(season.ucl?.completed) &&
                currentSeasonNumber < 3 && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      id="continue-dynasty-offseason-btn"
                      type="button"
                      onClick={() => {
                        // Season 1 can only enter the Hall of Fame from this screen.
                        if (currentSeasonNumber === 1 && !season.legacyArchived) setAskHofRegister(true);
                        else setBridgeStoryOpen(true);
                      }}
                      className="btn-primary px-5 py-2.5 text-xs sm:text-sm tabular-nums whitespace-nowrap"
                    >
                      다음 시즌 왕조 이어가기 (시즌 {currentSeasonNumber + 1}/3)
                    </button>
                    <InfoHelpButton
                      title="3시즌 왕조 안내"
                      align="right"
                      guideTab="legacy"
                      guideSection="guide-legacy-dynasty"
                      items={[
                        '지금 스쿼드와 이적 자금으로 시즌 3까지 갑니다. 시즌 사이에 노화, 정산, 유스, 여름 이적시장을 차례로 거칩니다.',
                        '시즌 1 기록과 왕조 기록은 따로 남습니다. 글로벌 랭킹과 왕조 랭킹에는 스몰클럽 기록만 오릅니다.',
                        '나이 든 주전은 오프시즌마다 능력치가 떨어지거나 은퇴합니다. 유스를 미리 키워 두세요.',
                      ]}
                    />
                  </div>
                )}

              {/* High-Visibility Golden Trophy Cabinet Button */}
              {(() => {
                const hasNewTrophies = liveTrophyItems.length > seenTrophyCount;
                return (
                  <button
                    id="summary-trophy-cabinet-btn"
                    type="button"
                    onClick={() => {
                      markTrophiesSeen(trophySeenKey, liveTrophyItems.length);
                      setSeenTrophyCount(liveTrophyItems.length);
                      setTrophyCabinetOpen(true);
                    }}
                    className={`btn-ghost px-4 py-2.5 text-xs text-amber-100 whitespace-nowrap tabular-nums hover:bg-amber-500/25 hover:text-amber-100 ${
                      hasNewTrophies ? 'border-amber-300/80 bg-amber-500/20' : 'border-amber-400/60 bg-amber-500/12'
                    }`}
                  >
                    <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>트로피함</span>
                    <span className="rounded border border-amber-300/50 bg-amber-400/15 px-1.5 py-px text-[11px] font-black text-amber-200 leading-tight">
                      {liveTrophyItems.length}
                    </span>
                    {hasNewTrophies && (
                      <span className="rounded bg-amber-400 px-1.5 py-px text-[11px] font-black text-slate-950 leading-tight">
                        NEW
                      </span>
                    )}
                  </button>
                );
              })()}

              {/* v13.1.0 a text that came after the last match can still be read here */}
              {!isStoryMode &&
                state.dynasty &&
                season.managerInbox &&
                (phoneUsed || countUnreadMessages(season.clubBusiness?.events, season.managerInbox) > 0) && (
                  <PhoneButton
                    className="min-h-10"
                    onOpen={() => {
                      setPhoneUsed(true);
                      setPhoneTarget({ tab: 'messages' });
                    }}
                  />
                )}

              {/* Season 3 Dynasty Complete -> Direct Link to Global Dynasty Rankings */}
              {!isStoryMode &&
                Boolean(season.ucl?.completed) &&
                currentSeasonNumber === 3 && (
                  <button
                    type="button"
                    onClick={() => openLegacyModal('dynasty_ranking')}
                    className="btn-ghost border-amber-400/45 px-4 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10"
                  >
                    왕조 랭킹 보기 →
                  </button>
                )}

              {!isStoryMode && (
                <button
                  type="button"
                  onClick={() => setConfirmNewCareer(true)}
                  className="btn-ghost px-4 py-2.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  새 커리어 시작
                </button>
              )}
              {askHofRegister &&
                createPortal(
                  <div
                    className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3"
                    onClick={() => setAskHofRegister(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setAskHofRegister(false);
                    }}
                  >
                    <ModalBodyLock />
                    <div
                      id="hof-before-next-season"
                      role="alertdialog"
                      aria-modal="true"
                      aria-label="명예의 전당 등록 확인"
                      className="modal-panel w-full max-w-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="modal-header">
                        <h2 className="modal-title">명예의 전당에 남길까요?</h2>
                        <button
                          type="button"
                          aria-label="닫기"
                          onClick={() => setAskHofRegister(false)}
                          className="modal-close"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-4 p-4">
                        <p className="text-sm text-slate-200 break-keep">
                          시즌 1 기록은 지금만 등록할 수 있습니다. 시즌 2로 넘어가면 이 팀을 드림 매치에
                          부를 수 없습니다.
                        </p>
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAskHofRegister(false);
                              setBridgeStoryOpen(true);
                            }}
                            className="btn-ghost min-h-10 px-4 text-sm"
                          >
                            그냥 넘어가기
                          </button>
                          <button
                            type="button"
                            autoFocus
                            onClick={() => {
                              archiveCurrentSeasonNow();
                              setAskHofRegister(false);
                              setBridgeStoryOpen(true);
                            }}
                            className="btn-primary min-h-10 px-4 text-sm"
                          >
                            등록하고 넘어가기
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>,
                  document.body,
                )}
              {/* v12.88 a real confirm (two taps on the same spot used to wipe the career) */}
              {confirmNewCareer &&
                createPortal(
                  <div
                    className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3"
                    onClick={() => setConfirmNewCareer(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setConfirmNewCareer(false);
                    }}
                  >
                    <ModalBodyLock />
                    <div
                      role="alertdialog"
                      aria-modal="true"
                      aria-label="새 커리어 시작 확인"
                      className="modal-panel w-full max-w-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="modal-header">
                        <h2 className="modal-title">새 커리어 시작</h2>
                        <button
                          type="button"
                          aria-label="닫기"
                          onClick={() => setConfirmNewCareer(false)}
                          className="modal-close"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-3 p-4">
                        <p className="text-sm font-bold text-rose-200 break-keep">
                          지금 커리어가 삭제됩니다
                        </p>
                        <ul className="flex flex-wrap gap-1.5 text-[11px]">
                          <li className="hud-chip border-rose-500/35 text-rose-200">시즌 {currentSeasonNumber} 결산</li>
                          <li className="hud-chip border-rose-500/35 text-rose-200">왕조 진행</li>
                          {!season.ucl?.completed && (
                            <li className="hud-chip border-rose-500/35 text-rose-200">명예의 전당에 안 올린 기록</li>
                          )}
                        </ul>
                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            autoFocus
                            onClick={() => setConfirmNewCareer(false)}
                            className="btn-ghost min-h-10 px-4 text-sm"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmNewCareer(false);
                              resetGame();
                            }}
                            className="btn-ghost min-h-10 border-rose-400/60 px-4 text-sm text-rose-200 hover:bg-rose-500/12"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            삭제하고 시작
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>,
                  document.body,
                )}
            </div>
          </div>

          {/* Club + Manager Pixel Avatar + League Champion Pixel Trophy Card */}
          <div className="flex items-center gap-3 sm:gap-3.5 rounded-lg border border-line bg-canvas p-3.5 sm:p-4 shrink-0">
            {finalRank === 1 && (
              <div
                title={getLeagueTrophyDisplayName(season.leagueId)}
                className="flex h-16 w-14 shrink-0 items-center justify-center rounded-md border border-amber-400/30 bg-amber-500/10"
              >
                <PixelTrophySvg
                  variant={getLeagueTrophyVariant(season.leagueId)}
                  size={44}
                  animate
                />
              </div>
            )}
            <JerseySvg
              primaryColor={state.userClub.primaryColor}
              secondaryColor={state.userClub.secondaryColor}
              pattern={state.userClub.pattern}
              label={state.userClub.shortName}
              size={54}
            />
            <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-md border border-line bg-raised">
              <PixelManagerAvatar
                avatar={state.manager.avatar}
                clubPrimaryColor={state.userClub.primaryColor}
                clubSecondaryColor={state.userClub.secondaryColor}
                size={44}
              />
            </div>
            <div className="min-w-0">
              <div className="font-display text-2xl font-bold tabular-nums text-amber-300">
                {finalRank}위
              </div>
              <div className="break-keep text-xs font-bold leading-snug text-white">
                {state.userClub.name}
              </div>
              <div className="break-keep text-[11px] leading-snug text-slate-400">
                {formatManagerTitle(state.manager.name)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* v11.1.0: Season 3 Dynasty Final Archive View (Editorial Story + Trophy Cabinet + S1/S2/S3 Snapshots & Diff) */}
      {!isStoryMode &&
        Boolean(season.ucl?.completed) &&
        currentSeasonNumber === 3 &&
        (() => {
          const dynEntry = buildDynastyHallOfFameEntryFromState({
            state,
            chemistry,
          });
          if (!dynEntry) return null;
          const submitRes =
            lastDynastySubmitResult?.dynastyRunId === dynEntry.dynastyRunId
              ? lastDynastySubmitResult.result
              : null;
          return (
            <section className="space-y-2">
              <DynastyArchiveDetailView
                data={{
                  id: dynEntry.id,
                  clubTier: resolveDisplayTier(dynEntry.clubTier),
                  rank:
                    submitRes?.ok && submitRes.entered && submitRes.rank
                      ? submitRes.rank
                      : undefined,
                  grade: dynEntry.dynastyScore.grade,
                  dynastyScore: dynEntry.dynastyScore.totalScore,
                  scoreBreakdown: dynEntry.dynastyScore,
                  clubProfile: dynEntry.userClub,
                  managerName: dynEntry.managerName,
                  managerAvatar: dynEntry.managerAvatar ?? state.manager.avatar,
                  managerTraitId: dynEntry.managerTraitId,
                  managerRating: dynEntry.managerRating,
                  leagueId: dynEntry.leagueId,
                  leagueKoreanName: dynEntry.leagueKoreanName,
                  formation: dynEntry.formation,
                  defaultTactic: dynEntry.defaultTactic,
                  totalTrophies: dynEntry.totalTrophies,
                  leagueTitles: dynEntry.leagueTitles,
                  cupTitles: dynEntry.cupTitles,
                  uclTitles: dynEntry.uclTitles,
                  trebleCount: dynEntry.trebleCount,
                  hasLeagueThreepeat: dynEntry.hasLeagueThreepeat,
                  hasUclThreepeat: dynEntry.hasUclThreepeat,
                  awakenedCount: dynEntry.awakenedCount,
                  youthAwakenedCount: dynEntry.youthAwakenedCount,
                  seasonSnapshots: dynEntry.seasonSnapshots,
                  dynastyBestXi: dynEntry.dynastyBestXi,
                  finalStarters: dynEntry.finalStarters,
                  finalBench: dynEntry.finalBench,
                  dynastyStory: dynEntry.dynastyStory,
                  trophyCabinet: dynEntry.trophyCabinet,
                  epilogueBetrayals: dynEntry.epilogueBetrayals,
                  dynastyPlayerLedger: dynEntry.dynastyPlayerLedger,
                }}
                fallbackAvatar={state.manager.avatar}
                autoOpenEpilogue={activeBlockingModal === null}
                cabinetTheme={resolveEquippedCabinet(legacyState.mastery)}
                relics={resolveShownRelics(legacyState.mastery)}
                headerActions={
                  <div className="flex flex-wrap items-center gap-1.5">
                    {submitRes?.ok &&
                      ((submitRes.entered && submitRes.rank) ||
                        (submitRes.allTimeEntered && submitRes.allTimeRank)) && (
                        <span className="rounded-md border border-amber-400/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-amber-200 whitespace-nowrap">
                          왕조 랭킹{' '}
                          {[
                            submitRes.entered && submitRes.rank
                              ? `주간 ${submitRes.rank}위`
                              : null,
                            submitRes.allTimeEntered && submitRes.allTimeRank
                              ? `역대 ${submitRes.allTimeRank}위`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    <button
                      type="button"
                      onClick={() => openLegacyModal('dynasty_ranking')}
                      className="btn-ghost border-amber-400/45 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/10"
                    >
                      왕조 랭킹 보기 →
                    </button>
                  </div>
                }
              />
            </section>
          );
        })()}

      {/* v11.4.0: Compact Matchday Attendance & Deferred Commercial Economy Summary (Solo/Dynasty only) */}
      {!isStoryMode && (() => {
        const md = computeSeasonMatchdayRevenue({
          leagueMatches: season.userMatchHistory ?? [],
          cupMatches: season.userCupMatchHistory ?? [],
          uclMatches: season.userUclMatchHistory ?? [],
          clubs: season.clubs,
          standings: season.standings,
          cup: season.cup,
          ucl: season.ucl,
          squad: [...state.starters, ...state.bench],
          allPlayerStats: combinedStatsMap,
          seasonNumber: currentSeasonNumber,
          commercialTicketDeltaM: season.commercialTicketDeltaM ?? 0,
          seasonTurnoverCount: season.seasonTurnoverCount ?? 0,
          departedCorePlayers: season.departedCorePlayers ?? [],
        });
        const comM = season.pendingCommercialRevenueM ?? 0;
        const comLogs = season.commercialDecisionLogs ?? [];
        return (
          <section className="rounded-lg border border-line bg-panel px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="hud-title">관중 수입 · 구단 경영</span>
                {currentSeasonNumber < 3 && (
                  <span className="hud-chip border-emerald-500/35 bg-emerald-500/10 text-emerald-300">
                    오프시즌 정산에 합산
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                <span className="hud-chip border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200">
                  티켓 수익 {formatSignedEuroM(md.totalMatchdayRevenueM)}
                </span>
                <span
                  className={`hud-chip px-2 py-0.5 text-xs ${
                    comM > 0
                      ? 'border-sky-400/35 bg-sky-500/10 text-sky-200'
                      : comM < 0
                        ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                        : 'text-slate-300'
                  }`}
                >
                  경영 손익 {formatSignedEuroM(comM)}
                  {comLogs.length > 0 ? ` (${comLogs.length}건)` : ''}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[11px] text-slate-400 tabular-nums">
              <span>평균 관중률 <strong className="text-slate-200">{md.avgAttendancePct}%</strong></span>
              <span>홈 매진 <strong className="text-slate-200">{md.selloutCount}회</strong></span>
              <span>홈경기 기본 <strong className="text-emerald-300">{formatSignedEuroM(shownBaseGateM(md))}</strong></span>
              <span>빅매치·유럽 <strong className="text-emerald-300">{formatSignedEuroM(md.bigMatchBonusM)}</strong></span>
              <span>공격 축구 <strong className={md.attackEntertainmentBonusM >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{formatSignedEuroM(md.attackEntertainmentBonusM)}</strong></span>
              <span>스타 선수 <strong className="text-emerald-300">{formatSignedEuroM(md.starPowerBonusM)}</strong></span>
              {md.commercialTicketDeltaM !== 0 && (
                <span>경영 결정 <strong className={md.commercialTicketDeltaM > 0 ? 'text-emerald-300' : 'text-rose-300'}>{formatSignedEuroM(md.commercialTicketDeltaM)}</strong></span>
              )}
              {md.squadIdentityPenaltyM < 0 && md.squadIdentityPenaltyReason && (
                <span className="text-rose-300 font-semibold">
                  ⚠ {md.squadIdentityPenaltyReason}
                </span>
              )}
            </div>
          </section>
        );
      })()}

      {/* Season Score Breakdown Card (with Individual Awards Bonus!) */}
      {score && (
        <section className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-amber-400/50 bg-amber-500/10 font-display text-lg font-black text-amber-300">
                {score.grade}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1 break-keep text-[11px] font-bold text-amber-300">
                  <span>시즌 스코어</span>
                  <InfoHelpButton
                    title="시즌 스코어"
                    items={[
                      '리그마다 경기 수가 달라 승점은 38경기 기준으로 환산합니다.',
                      '여기에 순위, 컵, UCL, 개인 수상 같은 아래 항목을 모두 더합니다.',
                    ]}
                  />
                </div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {score.totalScore.toLocaleString()}점
                </div>
              </div>
            </div>
            {!isStoryMode && (
              <button
                type="button"
                onClick={() => setLegacyModalOpen(true)}
                className="btn-ghost px-3.5 py-2 text-xs hover:border-amber-400/50 hover:text-amber-300"
              >
                명예의 전당 · 업적 {ALL_ACHIEVEMENTS.length}종 →
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 lg:grid-cols-8 text-center">
            {[
              { label: '리그 환산 승점', val: score.leagueConvertedScore },
              {
                label:
                  typeof score.leagueDifficultyFactor === 'number'
                    ? `리그 순위 (×${score.leagueDifficultyFactor.toFixed(2)})`
                    : '리그 순위',
                val: score.leagueRankBonus,
                sub:
                  typeof score.leagueStrengthAvg === 'number'
                    ? `리그 평균 ${score.leagueStrengthAvg.toFixed(1)}`
                    : undefined,
              },
              { label: '자국 컵', val: score.cupBonus },
              { label: '챔피언스리그', val: score.uclBonus },
              { label: '우승·대기록', val: score.honorsBonus },
              { label: '스쿼드·감독 궁합', val: score.squadCraftBonus ?? 0, highlight: true },
              { label: '언더독 보너스', val: score.underdogBonus },
              { label: '개인 수상', val: score.awardsBonus ?? 0, highlight: true },
            ].map((item) => (
              <div
                key={item.label}
                className={`p-2.5 ${
                  item.highlight && item.val > 0 ? 'bg-amber-500/10' : 'bg-canvas'
                }`}
              >
                <div className="break-keep text-[11px] text-slate-400">{item.label}</div>
                <div
                  className={`mt-0.5 text-sm font-black tabular-nums ${
                    item.highlight && item.val > 0
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }`}
                >
                  +{item.val.toLocaleString()}
                </div>
                {item.sub && (
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {item.sub}
                  </div>
                )}
              </div>
            ))}
          </div>

          {ffpPenaltyPoints > 0 && (() => {
            const tier = resolveFfpPenaltyTier(score.ffpPenaltyPct, score.ffpTier);
            const isTier1 = tier === 1;
            return (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] tabular-nums ${
                  isTier1
                    ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                }`}
              >
                <span className={`font-bold ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                  {formatFfpScorePenaltyLabel(score.ffpPenaltyPct, score.ffpTier)}
                </span>
                <span className={`whitespace-nowrap font-black ${isTier1 ? 'text-amber-300' : 'text-rose-300'}`}>
                  -{ffpPenaltyPoints.toLocaleString()}점
                </span>
              </div>
            );
          })()}

          {score.honorsBonusDetails && score.honorsBonusDetails.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-amber-300">우승·대기록 가산점:</span>
              {score.honorsBonusDetails.map((detail) => (
                <span
                  key={detail}
                  className="hud-chip border-amber-500/25 bg-amber-500/8 text-amber-100"
                >
                  {detail}
                </span>
              ))}
            </div>
          )}

          {score.squadCraftDetails && score.squadCraftDetails.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-emerald-300">전력·케미·감독 궁합:</span>
              {score.squadCraftDetails.map((detail) => (
                <span
                  key={detail}
                  className="hud-chip border-emerald-500/25 bg-emerald-500/8 text-emerald-100"
                >
                  {shownScoreDetail(detail)}
                </span>
              ))}
            </div>
          )}

          {score.awardsBonusDetails && score.awardsBonusDetails.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-amber-300">개인 수상 가산점:</span>
              {score.awardsBonusDetails.map((detail) => (
                <span
                  key={detail}
                  className="hud-chip border-amber-500/25 bg-amber-500/8 text-amber-100"
                >
                  {shownScoreDetail(detail, isStoryMode)}
                </span>
              ))}
            </div>
          )}

          {(() => {
            // v12.72.0: 스토리는 '역대 강팀 랭킹'(자기 시나리오 팀이 다음 목표로 뜨던 문제) 대신 그 시즌 실제 기록과 비교한다.
            const storyMeta = state.storyMode
              ? getStoryScenarioMeta(state.storyMode.scenarioId)
              : null;
            if (storyMeta) {
              const real = storyMeta.historicalLeagueRecord;
              const ptsDiff = pureLeaguePoints - real.points;
              return (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-xs text-emerald-100">
                  <span className="hud-chip border-amber-400/30 bg-amber-400/15 text-amber-300">
                    실제 역사 비교
                  </span>
                  <span className="break-keep font-semibold tabular-nums">
                    실제 {storyMeta.seasonLabel} {storyMeta.clubName} {real.rank}위 · {real.points}점 → 이번 시즌{' '}
                    {leagueRankForAnalytics}위 · {pureLeaguePoints}점 (
                    {ptsDiff > 0 ? `+${ptsDiff}` : ptsDiff}점)
                  </span>
                </div>
              );
            }
            const histComp = compareScoreWithHistoricalTeams(score.totalScore);
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-emerald-100">
                  <span className="hud-chip border-amber-400/30 bg-amber-400/15 text-amber-300">
                    역대 강팀 비교
                  </span>
                  <span className="break-keep font-semibold">{histComp.feedbackText}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLegacyModalOpen(true)}
                  className="btn-ghost shrink-0 whitespace-nowrap min-h-9 px-3 text-xs font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                >
                  역대 랭킹표 보기 →
                </button>
              </div>
            );
          })()}

          {!isStoryMode &&
            currentSeasonNumber === 1 &&
            isSupabaseConfigured &&
            uclCompleted && (() => {
            if (!isTierRankingEligible(state.clubTier)) {
              return (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-3.5 py-2 text-xs">
                  <ClubTierBadge tier={state.clubTier} />
                  <span className="font-semibold text-slate-300 break-keep">{TIER_RANKING_NOTICE}</span>
                </div>
              );
            }
            const fullPoolEligible = isFullFiveLeagueDraftPool(
              state.draftLeaguePool,
            );
            if (!fullPoolEligible) {
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-rose-300">
                    <span className="hud-chip border-rose-400/40 bg-rose-500/20 text-rose-200">
                      일일 랭킹 제외
                    </span>
                    <span className="font-semibold break-keep">
                      5대 리그를 모두 고르지 않은 드래프트입니다. 명예의 전당에는 남고 일일 랭킹에는 오르지 않습니다.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openLegacyModal('global_top15')}
                    className="tap-pad shrink-0 text-[11px] font-bold text-sky-300 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    일일 랭킹 보기 →
                  </button>
                </div>
              );
            }

            const runSubmit =
              lastGlobalSubmitResult &&
              season.runId &&
              lastGlobalSubmitResult.runId === season.runId
                ? lastGlobalSubmitResult.result
                : null;
            const submitOk = Boolean(runSubmit?.ok);
            const submitError =
              runSubmit && !runSubmit.ok ? (runSubmit.error ?? null) : null;
            const enteredRank =
              submitOk && runSubmit?.entered && runSubmit.rank
                ? runSubmit.rank
                : null;
            const enteredAllTimeRank =
              submitOk && runSubmit?.allTimeEntered && runSubmit.allTimeRank
                ? runSubmit.allTimeRank
                : null;
            const cutoffScore =
              (submitOk ? runSubmit?.cutoffScore : null) ??
              globalCutoffInfo?.cutoffScore ??
              null;
            const totalCount =
              (submitOk ? runSubmit?.totalCount : null) ??
              globalCutoffInfo?.totalCount ??
              null;

            if (
              enteredRank === null &&
              enteredAllTimeRank === null &&
              totalCount === null &&
              !submitError
            ) {
              return null;
            }

            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-300">
                  <span className="hud-chip border-sky-400/30 bg-sky-500/15 text-sky-300">
                    역대 TOP {GLOBAL_ALL_TIME_TOP_LIMIT} · 주간 TOP {GLOBAL_WEEKLY_TOP_LIMIT} · 일일 TOP {GLOBAL_DAILY_TOP_LIMIT}
                  </span>
                  {enteredRank !== null || enteredAllTimeRank !== null ? (
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {[
                        enteredRank !== null ? `오늘 ${enteredRank}위` : null,
                        enteredAllTimeRank !== null
                          ? `역대 ${enteredAllTimeRank}위`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      에 올랐습니다
                    </span>
                  ) : submitError ? (
                    <span className="font-semibold text-rose-300 break-keep">
                      랭킹에 올리지 못했습니다 ({submitError})
                      {totalCount !== null
                        ? ` · 오늘 ${totalCount}/${GLOBAL_DAILY_TOP_LIMIT}팀 등록`
                        : ''}
                    </span>
                  ) : totalCount !== null && totalCount < GLOBAL_DAILY_TOP_LIMIT ? (
                    <span className="text-slate-300 tabular-nums">
                      오늘 {totalCount}/{GLOBAL_DAILY_TOP_LIMIT}팀 등록
                    </span>
                  ) : cutoffScore !== null ? (
                    <span className="text-slate-400 tabular-nums">
                      오늘 {GLOBAL_DAILY_TOP_LIMIT}위 커트라인{' '}
                      <strong className="text-slate-200">
                        {cutoffScore.toLocaleString()}점
                      </strong>
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => openLegacyModal('global_top15')}
                  className="tap-pad shrink-0 text-[11px] font-bold text-sky-300 hover:underline cursor-pointer whitespace-nowrap"
                >
                  글로벌 랭킹 보기 →
                </button>
              </div>
            );
          })()}
        </section>
      )}

      {/* 8-Tab Full Competition Records, Odds Timeline & News Bar (7-Tab in Story Mode) */}
      <div
        className={`grid grid-cols-2 gap-1 rounded-lg border border-line bg-panel p-1 sm:grid-cols-4 ${
          isStoryMode ? 'lg:grid-cols-7' : 'lg:grid-cols-8'
        }`}
      >
        {(
          [
            ['overview', '요약 · 시상'],
            ['my_team', '내 팀 결산'],
            ['league', '리그 기록'],
            ['cup', season.cup?.meta.koreanName ?? '자국 컵'],
            ['ucl', '챔피언스리그'],
            ['odds', '배당 추이'],
            ...(!isStoryMode
              ? ([['news', '뉴스 · 커뮤니티']] as [SummaryMainTab, string][])
              : []),
            ['history', `전체 경기 (${fullMatchEntries.length})`],
          ] as [SummaryMainTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            id={id === 'league' ? 'season-analytics-tab-btn' : undefined}
            type="button"
            onClick={() => setMainTab(id)}
            className={`inline-flex min-w-0 items-center justify-center rounded-md py-2.5 px-2 text-xs font-bold tabular-nums transition-colors duration-150 cursor-pointer ${
              mainTab === id
                ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      <div data-swipe-body className="space-y-5">
      {/* TAB: FULL SEASON ODDS TIMELINE (0R -> 38R/34R League + UCL & Ballon d'Or) */}
      {mainTab === 'odds' && (() => {
        const leagueTitleHist = leagueOddsHistories.titleOddsHistory;
        const firstUserEntry = leagueTitleHist[0]?.entries.find((e) => e.isUser);
        const lastUserEntry =
          leagueTitleHist[leagueTitleHist.length - 1]?.entries.find((e) => e.isUser);
        const probShift =
          firstUserEntry && lastUserEntry
            ? round1(lastUserEntry.probabilityPct - firstUserEntry.probabilityPct)
            : null;
        const hasUclOdds =
          Boolean(season.ucl) &&
          (uclOddsHistories.uclTitleOddsHistory.length > 0 ||
            uclOddsHistories.ballonDorOddsHistory.length > 0);
        const uclStep = season.ucl ? getUclOddsStepInfo(season.ucl) : null;

        return (
          <div className="space-y-5">
            {/* 1. Regular League Full-Season Odds Timeline */}
            <section className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="hud-title text-sm sm:text-base">
                    {league.koreanName} 배당 추이
                  </h3>
                </div>
                {firstUserEntry && lastUserEntry && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/[0.08] px-3 py-1.5 text-[11px] font-bold tabular-nums">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="text-slate-300">개막</span>
                    <span className="text-white">
                      {formatOddsMultiplier(firstUserEntry.decimalOdds)}
                    </span>
                    <span className="text-slate-500">→</span>
                    <span className="text-slate-300">최종</span>
                    <span className="text-emerald-300">
                      {lastUserEntry.isClinched
                        ? '우승 확정'
                        : lastUserEntry.isEliminated
                          ? '우승 불가'
                          : `${formatOddsMultiplier(lastUserEntry.decimalOdds)} (${formatOddsPct(lastUserEntry.probabilityPct)})`}
                    </span>
                    {probShift !== null && Math.abs(probShift) >= 0.1 && (
                      <span
                        className={`text-[11px] font-black whitespace-nowrap ${
                          probShift > 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {probShift > 0
                          ? `▲ +${formatDecimal1(probShift)}%p`
                          : `▼ ${formatDecimal1(probShift)}%p`}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <LiveOddsGraphPanel
                titleHistory={leagueOddsHistories.titleOddsHistory}
                mvpHistory={leagueOddsHistories.mvpOddsHistory}
                totalRounds={season.totalRounds}
                currentRound={season.currentRound}
                userClubName={state.userClub.name}
                disableKeyAndSwipe
                footerContextText={`${league.koreanName} 개막~${season.totalRounds}R 배당 기록`}
              />
            </section>

            {/* 2. UCL Title & Ballon d'Or Predictive Odds Timeline */}
            {hasUclOdds && uclStep && (
              <section className="rounded-lg border border-sky-500/30 bg-panel p-4 sm:p-5 space-y-4">
                <div className="min-w-0">
                  <h3 className="hud-title hud-title--sky text-sm sm:text-base">
                    챔피언스리그 우승 · {isStoryMode ? '최우수 선수' : '발롱도르'} 배당 추이
                  </h3>
                </div>

                <LiveOddsGraphPanel
                  key={`summary-ucl-odds-${oddsDefaultUclCategory}`}
                  mode="ucl"
                  defaultCategory={oddsDefaultUclCategory}
                  titleHistory={uclOddsHistories.uclTitleOddsHistory}
                  mvpHistory={uclOddsHistories.ballonDorOddsHistory}
                  totalRounds={uclStep.maxSteps}
                  currentRound={uclStep.step}
                  userClubName={state.userClub.name}
                  awardName={isStoryMode ? '최우수 선수' : undefined}
                  disableKeyAndSwipe
                />
              </section>
            )}
          </div>
        );
      })()}

      {/* TAB: SEASON-END NEWS & FAN COMMUNITY (Solo/Dynasty only) */}
      {!isStoryMode && mainTab === 'news' && (
        <section className="rounded-lg border border-line bg-panel p-4 sm:p-5">
          <NewsFeedPanel
            feed={seasonEndNewsFeed}
            clubName={state.userClub.name}
            managerAvatar={state.manager.avatar}
            clubPrimaryColor={state.userClub.primaryColor}
            clubSecondaryColor={state.userClub.secondaryColor}
            embedded
          />
        </section>
      )}

      {/* TAB 1B: MY TEAM SEASON ARCHIVE (FORMATION PITCH + COACHING + LEADERS + AWAKENING + HONORS) */}
      {mainTab === 'my_team' && (() => {
        const scopeStatsMap = uclCompleted
          ? combinedStatsMap
          : mergePlayerStatsMaps(season.allPlayerStats, season.cupPlayerStats);
        const myTeamStats = Object.values(
          projectStatsMapForClub(scopeStatsMap, USER_CLUB_ID),
        );
        const playedLeagueForUser = (st: PlayerSeasonStats | null | undefined) =>
          Boolean(
            st &&
              hasPlayerEarnedCompetitionTrophy({
                stats: st,
                clubId: USER_CLUB_ID,
                competition: 'league',
              }),
          );
        const honors: TeamArchiveHonorBadge[] = [];
        if (isTreble) honors.push({ label: '트레블', tone: 'gold', icon: 'crown' });
        if (finalRank === 1) {
          honors.push({ label: `${league.koreanName} 우승`, tone: 'gold', icon: 'trophy' });
          if (userRow && userRow.lost === 0) {
            honors.push({ label: '무패 우승', tone: 'emerald', icon: 'spark' });
          }
        } else if (qualifiedForUcl) {
          honors.push({ label: `UCL 진출 (리그 ${finalRank}위)`, tone: 'sky' });
        }
        if (wonCup && season.cup) {
          honors.push({ label: `${season.cup.meta.koreanName} 우승`, tone: 'gold', icon: 'trophy' });
        }
        if (wonUcl) {
          honors.push({ label: '챔피언스리그 우승', tone: 'sky', icon: 'trophy' });
        }
        if (globalAwards?.ballonDorWinner?.stats.isUserTeam) {
          honors.push({
            label: `${isStoryMode ? '시즌 최우수 선수' : '발롱도르'} · ${globalAwards.ballonDorWinner.stats.playerName}`,
            tone: 'gold',
          });
        }
        if (awards?.poty?.isUserTeam && playedLeagueForUser(awards.poty)) {
          honors.push({
            label: `리그 올해의 선수 · ${awards.poty.playerName}`,
            tone: 'gold',
          });
        }
        // v12.59.0 level on goals / clean sheets: every user co-winner gets the (shared) honour
        const bootHonor = getSeasonTitleWinners(awards, 'golden_boot');
        for (const w of bootHonor.winners) {
          if (!w.isUserTeam || !playedLeagueForUser(w)) continue;
          honors.push({
            label: `리그 ${bootHonor.shared ? '공동 ' : ''}득점왕 · ${w.playerName}`,
            tone: 'emerald',
          });
        }
        const gloveHonor = getSeasonTitleWinners(awards, 'golden_glove');
        const gloveWinners =
          gloveHonor.winners.length > 0
            ? gloveHonor.winners
            : [awards?.bestXi.find((x) => x.slotLabel === 'GK')?.stats].filter(
                (x): x is NonNullable<typeof x> => Boolean(x),
              );
        for (const w of gloveWinners) {
          if (!w.isUserTeam || w.position !== 'GK' || !playedLeagueForUser(w)) continue;
          honors.push({
            label: `${gloveHonor.shared ? '공동 ' : ''}최고 GK · ${w.playerName}`,
            tone: 'sky',
          });
        }
        const bestDefender =
          awards?.bestDefender ??
          awards?.bestXi.find((x) => x.stats.position === 'DF')?.stats ??
          null;
        if (
          bestDefender?.isUserTeam &&
          bestDefender.position === 'DF' &&
          playedLeagueForUser(bestDefender)
        ) {
          honors.push({
            label: `최우수 수비수 · ${bestDefender.playerName}`,
            tone: 'emerald',
          });
        }
        if (season.legacyArchived) {
          honors.push({ label: '명예의 전당 등록', tone: 'gold' });
        }

        const playedRounds = Math.max(
          1,
          userRow?.played ?? season.totalRounds,
        );
        const computedMgrRating = computeUserSeasonManagerRating({
          finalLeagueRank: finalRank,
          wonCup: didUserWinCup(season.cup, USER_CLUB_ID),
          wonUcl: didUserWinUcl(season.ucl, USER_CLUB_ID),
          leagueLosses: userRow?.lost ?? 0,
          leaguePlayed: playedRounds,
          converted38Points: ((userRow?.points ?? 0) / playedRounds) * 38,
          chemistry: chemistry.total,
          managerSynergyCount: 0,
        });
        const effectiveTotalOvr =
          Math.round(
            ((ratings.effectiveAtt +
              ratings.effectiveMid +
              ratings.effectiveDef) /
              3) *
              10,
          ) / 10;
        const soloTeamStory = generateSoloSeasonTeamStory({
          userClubName: state.userClub.name,
          managerName: state.manager.name,
          managerTraitId: state.manager.traitId,
          managerRating: computedMgrRating,
          staffCoachId: season.staffCoach?.hiredCoachId ?? null,
          formation: state.formation,
          tactic: season.defaultTactic,
          leagueName: league.koreanName,
          clubs: season.clubs,
          standings: season.standings,
          fixtures: season.fixtures,
          totalRounds: season.totalRounds,
          userMatchHistory: season.userMatchHistory,
          userCupMatchHistory: season.userCupMatchHistory,
          userUclMatchHistory: season.userUclMatchHistory,
          cup: season.cup,
          ucl: season.ucl,
          starters: state.starters,
          bench: state.bench,
          combinedStatsMap: scopeStatsMap,
          baseAvgOvr: starterOvr,
          effectiveOvr: effectiveTotalOvr,
          chemistry: chemistry.total,
          ffpTier: season.budgetState?.ffpTier,
          tacticalAdaptation: season.tacticalAdaptation ?? null,
          tradeHistory: season.transferMarket?.tradeHistory ?? [],
          storyCrisisLog: season.storyCrisisLog ?? null,
          managerSynergyCount: ratings.managerMatchedCount,
          // Story mode is a single campaign: no "첫 시즌", "세 시즌", "다음 시즌"
          seasonNumber: state.storyMode ? undefined : (currentSeasonNumber as 1 | 2 | 3),
          isTitleDefense: !state.storyMode && Boolean(season.defendingChampionLeague),
          openingExpectedRank: resolveOpeningExpectedRank(season.titleOddsHistory),
          coachHiredRound: season.staffCoach?.hiredRound,
        });

        const inSeasonAcademyEvents = filterInSeasonAcademyEvents(
          season.academyGrowthEvents,
          currentSeasonNumber,
        ).filter((ev) => ev.newOvr > ev.oldOvr);
        const inSeasonMatchYouthEvents = filterInSeasonYouthMatchEvents(
          season.youthMatchGrowthEvents,
          currentSeasonNumber,
          season.totalRounds,
        );

        return (
          <div className="space-y-4">
            <TeamSeasonArchiveTab
              milestoneLabel={
                uclCompleted
                  ? '모든 대회가 끝난 뒤의 스쿼드'
                  : '리그가 끝난 시점의 스쿼드'
              }
              club={state.userClub}
              managerName={state.manager.name}
              managerAvatar={state.manager.avatar}
              managerTraitId={state.manager.traitId}
              staffCoachId={season.staffCoach?.hiredCoachId ?? null}
              budgetState={season.budgetState ?? null}
              formation={state.formation}
              tactic={season.defaultTactic}
              starters={state.starters}
              bench={state.bench}
              leagueName={league.koreanName}
              leagueRank={finalRank}
              standingRow={userRow ?? null}
              cupResultLabel={
                season.cup ? getUserCupResultLabel(season.cup, USER_CLUB_ID) : null
              }
              uclResultLabel={
                season.ucl ? getUserUclResultLabel(season.ucl, USER_CLUB_ID) : null
              }
              seasonScore={
                score ? { totalScore: score.totalScore, grade: score.grade } : null
              }
              honors={honors}
              teamStats={myTeamStats}
              teamStory={soloTeamStory}
              currentSeasonNumber={currentSeasonNumber}
              thisSeasonAwakenedIds={thisSeasonAwakenedIds}
              onInspectPlayer={(p) =>
                openPlayerById(p.id, scopeStatsMap[p.id] ?? null)
              }
              onInspectStats={(st) => openPlayerById(st.playerId, st)}
            />

            {(inSeasonAcademyEvents.length > 0 ||
              inSeasonMatchYouthEvents.length > 0) && (
              <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-4 space-y-2.5 break-keep">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold text-white">
                    {isStoryMode ? '이번 시즌' : `시즌 ${currentSeasonNumber}`} 성골 유스 성장
                  </h3>
                  {!isStoryMode && (
                    <span className="text-[11px] font-semibold text-slate-400">
                      오프시즌 성장 제외
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 tabular-nums">
                  {inSeasonMatchYouthEvents.map((ev) => (
                    <span
                      key={`match-${ev.playerId}-${ev.round}-${ev.newOvr}`}
                      className="inline-flex items-center gap-1.5 rounded border border-emerald-400/40 bg-emerald-500/[0.10] px-2 py-1 text-[11px] font-bold text-emerald-100"
                    >
                      <span className="text-[11px] font-black text-emerald-300">
                        1군 {ev.round}R
                      </span>
                      <span>{ev.playerName}</span>
                      <span className="font-mono text-emerald-300">
                        {ev.oldOvr}→{ev.newOvr} (+{ev.ovrDelta})
                      </span>
                    </span>
                  ))}
                  {inSeasonAcademyEvents.map((ev) => (
                    <span
                      key={ev.id}
                      className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-bold ${
                        ev.isBreakthrough
                          ? 'border-amber-400/50 bg-amber-500/[0.12] text-amber-100'
                          : 'border-line bg-canvas text-slate-200'
                      }`}
                    >
                      <span className="text-[11px] font-black text-amber-300">
                        {ev.isBreakthrough
                          ? `★ ${breakthroughLabel(ev.breakthroughTag)}`
                          : '아카데미'}
                      </span>
                      <span>{ev.playerName}</span>
                      <span className="font-mono text-emerald-300">
                        {ev.oldOvr}→{ev.newOvr} (+{ev.ovrDelta})
                      </span>
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* TAB 1: GLOBAL AWARDS (BALLON D'OR + WORLD BEST XI) & COMBINED SUMMARY */}
      {mainTab === 'overview' && (
        <div className="space-y-5">
          {/* Gate banner before UCL completes — Ballon d'Or & World Best XI awarded ONCE at full season end */}
          {!uclCompleted && canStartUcl && (
            <div className="rounded-lg border border-sky-500/30 bg-ucl p-4 sm:p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="shrink-0 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5">
                    <PixelTrophySvg variant="ballon_dor" size={52} animate />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="flex items-center gap-1.5 break-keep text-base sm:text-lg font-extrabold text-white">
                      <span>
                        {isStoryMode
                          ? '시즌 최우수 선수 · 베스트 11은 UCL이 끝나면 발표'
                          : '발롱도르 · 월드 베스트 11은 UCL이 끝나면 발표'}
                      </span>
                      <InfoHelpButton
                        title="시즌 시상"
                        items={[
                          isStoryMode
                            ? `리그, 자국 컵, ${state.storyMode?.uclLabel ?? 'UCL 16강'} 기록을 합쳐 한 번만 시상합니다.`
                            : '리그, 자국 컵, UCL 기록을 합쳐 한 번만 시상합니다.',
                          'UCL은 직접 치러도, 자동으로 끝내도 됩니다.',
                        ]}
                      />
                    </h2>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={enterUclMode}
                    className="btn-ghost border-sky-400/45 px-4 py-2.5 text-xs text-sky-200 hover:bg-sky-500/10"
                  >
                    {isStoryMode
                      ? `${state.storyMode?.uclLabel ?? 'UCL 16강'} 도전하기`
                      : '챔피언스리그 도전하기'}
                  </button>
                  {!isStoryMode && (
                    <button
                      type="button"
                      onClick={skipUclToFinalSummary}
                      className="btn-ghost whitespace-normal break-keep border-amber-400/40 px-4 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10"
                    >
                      UCL 자동진행 · 최종 결산
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {uclCompleted && season.ucl?.userParticipated === false && season.ucl.championTeamId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/25 bg-sky-500/8 px-4 py-2.5 text-xs text-sky-100">
              <span className="break-keep">
                이번 시즌 챔피언스리그 우승:{' '}
                <strong className="text-amber-300">
                  {uclClubsById[season.ucl.championTeamId]?.name ?? season.ucl.championTeamId}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setMainTab('ucl')}
                className="tap-pad whitespace-nowrap font-bold text-sky-300 hover:text-white hover:underline cursor-pointer"
              >
                UCL 대진표 보기 →
              </button>
            </div>
          )}

          {globalAwards && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Ballon d'Or Winner + TOP 5 */}
              <div className="lg:col-span-6 space-y-4">
                {globalAwards.ballonDorWinner && (
                  <div className="card-legend-glow relative w-full overflow-hidden rounded-lg p-5 text-left">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="text-[11px] font-black text-amber-300">
                          {isStoryMode ? '시즌 최우수 선수' : '시즌 발롱도르 수상자'}
                        </div>
                        <div>
                          <PlayerNameButton
                            onClick={() =>
                              openPlayerById(
                                globalAwards.ballonDorWinner!.stats.playerId,
                                globalAwards.ballonDorWinner!.stats,
                              )
                            }
                            className="font-display text-2xl font-bold leading-tight text-white sm:text-3xl"
                          >
                            {globalAwards.ballonDorWinner.stats.playerName}
                          </PlayerNameButton>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200">
                          <ClubTag
                            shortName={globalAwards.ballonDorWinner.stats.teamShortName}
                            primaryColor={globalAwards.ballonDorWinner.stats.teamPrimaryColor}
                            isUserTeam={globalAwards.ballonDorWinner.stats.isUserTeam}
                            size="sm"
                          />
                          <span className="font-semibold">
                            {globalAwards.ballonDorWinner.stats.teamName} (
                            {formatMainPositions({
                              mainPositions: globalAwards.ballonDorWinner.stats.mainPositions,
                            })}
                            )
                          </span>
                        </div>
                        <p className="flex flex-wrap gap-x-2.5 text-xs text-slate-300 pt-1">
                          {globalAwards.ballonDorWinner.reason.split(' / ').map((part) => (
                            <span key={part} className="break-keep">
                              {part}
                            </span>
                          ))}
                        </p>
                      </div>

                      <div className="flex flex-col items-center shrink-0">
                        <PixelTrophySvg variant="ballon_dor" size={64} animate />
                        <span className="mt-1 whitespace-nowrap font-display text-sm font-bold tabular-nums text-amber-300">
                          평점 {globalAwards.ballonDorWinner.stats.avgRating.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-4 divide-x divide-amber-400/20 border-t border-amber-400/20 pt-3 text-center text-xs tabular-nums">
                      <div className="px-2">
                        <div className="text-[11px] text-slate-400">출전</div>
                        <div className="font-display text-base font-bold text-white">
                          {globalAwards.ballonDorWinner.stats.appearances}
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[11px] text-slate-400">득점</div>
                        <div className="font-display text-base font-bold text-emerald-300">
                          {globalAwards.ballonDorWinner.stats.goals}
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[11px] text-slate-400">도움</div>
                        <div className="font-display text-base font-bold text-sky-300">
                          {globalAwards.ballonDorWinner.stats.assists}
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[11px] text-slate-400">MOM</div>
                        <div className="font-display text-base font-bold text-amber-300">
                          {globalAwards.ballonDorWinner.stats.momCount}회
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 text-right text-[11px] text-amber-300/80">
                      이름을 누르면 대회별 기록
                    </div>
                  </div>
                )}

                {/* Ballon d'Or TOP 5 Ranking */}
                <div className="rounded-lg border border-line bg-panel p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
                    <span className="hud-title hud-title--gold">
                      {isStoryMode ? '시즌 최우수 선수 TOP 5' : '발롱도르 TOP 5'}
                    </span>
                    {uclOddsHistories.ballonDorOddsHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOddsDefaultUclCategory('mvp');
                          setMainTab('odds');
                        }}
                        className="inline-flex min-h-8 items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <TrendingUp className="w-3 h-3 shrink-0" />
                        {isStoryMode ? '최우수 선수' : '발롱도르'} 배당 추이 →
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {globalAwards.ballonDorTop5.map((cand) => (
                      <div
                        key={`${cand.stats.teamId}-${cand.stats.playerId}`}
                        className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs ${
                          cand.stats.isUserTeam
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-transparent bg-canvas'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-display text-xs font-bold ${
                              cand.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : cand.rank <= 3
                                  ? 'bg-hover text-white'
                                  : 'bg-raised text-slate-400'
                            }`}
                          >
                            {cand.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <PlayerNameButton
                                onClick={() => openPlayerById(cand.stats.playerId, cand.stats)}
                                className="font-bold text-white"
                              >
                                {cand.stats.playerName}
                              </PlayerNameButton>
                              <ClubTag
                                shortName={cand.stats.teamShortName}
                                primaryColor={cand.stats.teamPrimaryColor}
                                isUserTeam={cand.stats.isUserTeam}
                              />
                            </div>
                            {/* each piece ("평점 8.01", "리그 우승") stays whole: a line only breaks between pieces */}
                            <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] leading-snug text-slate-400">
                              {cand.reason.split(' / ').map((part) => (
                                <span key={part} className="break-keep">
                                  {part}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="text-xs font-bold text-amber-300">
                            {cand.stats.goals}G {cand.stats.assists}A
                          </div>
                          <div className="text-[11px] text-slate-400">
                            평점 {cand.stats.avgRating.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* World Best XI Pitch */}
              <div className="lg:col-span-6">
                <BestXiPitchCard
                  title={
                    isStoryMode
                      ? `시즌 베스트 11 (4-3-3) · ${state.storyMode?.hasUcl ? '리그·컵·UCL' : '리그·컵'} 기준`
                      : 'FIFA 월드 베스트 11 (4-3-3)'
                  }
                  entries={globalAwards.worldBestXi}
                  accentLabel={`내 팀 ${globalAwards.worldBestXi.filter((x) => x.stats.isUserTeam).length}명`}
                  onSelectPlayer={(st) => openPlayerById(st.playerId, st)}
                />
              </div>
            </div>
          )}

          {/* Combined Season Analytics */}
          <div className="space-y-3 pt-2">
            <div className="hud-title text-sm">
              내 팀 모든 대회 합산 기록
            </div>
            <TeamAnalyticsTab
              teamAnalytics={combinedTeamAnalytics}
              squadRows={combinedSquadRows}
              clubName={state.userClub.name}
              onSelectPlayer={(playerId) => openPlayerById(playerId)}
            />
          </div>
        </div>
      )}

      {/* TAB 2: LEAGUE RECORDS, POTY, BEST XI, 5-LEAGUE STANDINGS */}
      {mainTab === 'league' && (
        <div className="space-y-5">
          {awards && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-4">
                {awards.poty && (
                  <div className="w-full rounded-lg border border-amber-400/30 bg-raised p-4 sm:p-5 text-left">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="break-keep text-[11px] font-black text-amber-300">
                          {league.koreanName} 올해의 선수 (리그 MVP)
                        </span>
                        <div className="mt-1.5">
                          <PlayerNameButton
                            onClick={() => openPlayerById(awards.poty!.playerId, awards.poty!)}
                            className="font-display text-2xl font-bold leading-tight text-white"
                          >
                            {awards.poty.playerName}
                          </PlayerNameButton>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-300">
                          <ClubTag
                            shortName={awards.poty.teamShortName}
                            primaryColor={awards.poty.teamPrimaryColor}
                            isUserTeam={awards.poty.isUserTeam}
                          />
                          <span>{awards.poty.teamName}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] text-amber-300">평균 평점</div>
                        <div className="font-display text-3xl font-bold tabular-nums text-amber-300">
                          {awards.poty.avgRating.toFixed(2)}
                        </div>
                        <div className="whitespace-nowrap text-[11px] tabular-nums text-slate-400">
                          {awards.poty.goals}G {awards.poty.assists}A · MOM {awards.poty.momCount}회
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <div className="flex items-center gap-1.5">
                      <div className="hud-title hud-title--gold text-sm">
                        {league.koreanName} 개인 기록 TOP 10
                      </div>
                      <InfoHelpButton
                        title="동률 처리"
                        size="sm"
                        items={[
                          '득점이나 도움이 같으면 순위도 같습니다. 1위가 여럿이면 득점왕·도움왕을 함께 받습니다.',
                          '골든 글러브는 무실점 경기가 가장 많은 골키퍼가 받고, 여럿이면 함께 받습니다.',
                          '순위가 같으면 다른 공격포인트, 평균 평점이 높은 순으로 놓습니다.',
                        ]}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      이름을 누르면 상세 기록
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-canvas p-1 text-[11px]">
                    {(
                      [
                        ['goals', '득점왕'],
                        ['assists', '도움왕'],
                        ['cleanSheets', '클린시트'],
                        ['rating', '평점'],
                      ] as [AwardRankTab, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setRankTab(id)}
                        className={`min-h-9 whitespace-nowrap rounded py-1.5 font-bold cursor-pointer transition-colors duration-150 ${
                          rankTab === id
                            ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-line bg-canvas">
                    <table className="w-full min-w-[300px] text-left text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-line text-[11px] text-slate-400">
                          <th className="py-2 px-2.5 w-8 text-center whitespace-nowrap">#</th>
                          <th className="py-2 px-2 whitespace-nowrap">선수 (소속팀)</th>
                          <th className="py-2 px-2 text-center whitespace-nowrap">포지션</th>
                          <th className="py-2 px-2.5 text-right text-white whitespace-nowrap">기록</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {activeLeaderboard.map((st, idx) => (
                          <tr
                            key={`${st.teamId}-${st.playerId}`}
                            className={`transition-colors ${
                              st.isUserTeam
                                ? 'bg-emerald-500/10'
                                : 'hover:bg-hover/40'
                            }`}
                          >
                            <td className="py-2 px-2.5 text-center font-display font-bold text-slate-400">
                              {leaderboardRanks[idx] ?? idx + 1}
                            </td>
                            <td className="py-2 px-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <PlayerNameButton
                                  onClick={() => openPlayerById(st.playerId, st)}
                                  className="font-bold text-slate-100"
                                >
                                  {st.playerName}
                                </PlayerNameButton>
                                <ClubTag
                                  shortName={st.teamShortName}
                                  primaryColor={st.teamPrimaryColor}
                                  isUserTeam={st.isUserTeam}
                                />
                                {leaderboardSharedIds.has(`${st.teamId}-${st.playerId}`) && (
                                  <span className="rounded border border-amber-500/40 px-1 text-[11px] font-bold text-amber-300">
                                    공동
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center text-[11px] text-slate-400">
                              {st.mainPositions[0]}
                            </td>
                            <td className="py-2 px-2.5 text-right font-display text-sm font-bold whitespace-nowrap text-emerald-300">
                              {rankTab === 'goals' && `${st.goals}골`}
                              {rankTab === 'assists' && `${st.assists}도움`}
                              {rankTab === 'cleanSheets' && `${st.cleanSheets}회`}
                              {rankTab === 'rating' && st.avgRating.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <BestXiPitchCard
                  title={`${league.koreanName} 시즌 베스트 11 (4-3-3)`}
                  entries={awards.bestXi}
                  accentLabel={`내 팀 ${awards.bestXi.filter((x) => x.stats.isUserTeam).length}명`}
                  onSelectPlayer={(st) => openPlayerById(st.playerId, st)}
                />
              </div>
            </div>
          )}

          {/* 5-League Final Standings + Domestic Cup Champions + Personal Leaders */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel p-3">
              <div className="hud-title text-sm">
                {isStoryMode
                  ? `${league.koreanName} 최종 결과`
                  : '유럽 5대 리그 최종 결과'}
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-canvas p-1">
                {LEAGUES.filter(
                  (lg) =>
                    lg.id === season.leagueId ||
                    Boolean(season.otherLeagues?.[lg.id]),
                ).map((lg) => {
                  const active = viewedLeagueId === lg.id;
                  const isMine = lg.id === season.leagueId;
                  return (
                    <button
                      key={lg.id}
                      type="button"
                      onClick={() => setSummaryLeagueId(lg.id)}
                      className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{lg.koreanName}</span>
                      {isMine && (
                        <span
                          className={`rounded px-1 text-[11px] font-black whitespace-nowrap ${
                            active
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-400/10 text-emerald-300/80'
                          }`}
                        >
                          내 팀
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {!isViewingUserLeague && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/15 px-4 py-2.5 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold text-white">
                    리그 우승:{' '}
                    <strong className="text-amber-300">
                      {viewedStandings[0]?.teamName ?? '-'} ({viewedStandings[0]?.points ?? 0}점)
                    </strong>
                  </span>
                  {viewedBgLeague?.cup?.championTeamId && (
                    <span className="font-bold text-amber-200">
                      {viewedBgLeague.cup.meta.koreanName} 우승:{' '}
                      <strong>
                        {viewedClubsById[viewedBgLeague.cup.championTeamId]?.name ??
                          viewedBgLeague.cup.championTeamId}
                      </strong>
                    </span>
                  )}
                </div>
                {viewedBgTopScorers[0] && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <span>득점왕:</span>
                    <PlayerNameButton
                      onClick={() =>
                        openPlayerById(viewedBgTopScorers[0].playerId, viewedBgTopScorers[0])
                      }
                      className="font-bold text-amber-300"
                    >
                      {viewedBgTopScorers[0].playerName}
                    </PlayerNameButton>
                    <span className="text-slate-400">
                      ({viewedBgTopScorers[0].goals}골)
                    </span>
                  </div>
                )}
              </div>
            )}

            <StandingsTable
              standings={viewedStandings}
              clubsById={viewedClubsById}
              uclSpots={viewedLeagueMeta.uclSpots}
              relegationSpots={viewedLeagueMeta.relegationSpots}
              onSelectClub={(clubId) => {
                const club = viewedClubsById[clubId];
                if (club) {
                  setInspectedClub({ club, leagueId: viewedLeagueId });
                }
              }}
            />

            {isViewingUserLeague &&
              (season.monthlyAwards?.history?.length ?? 0) > 0 && (
                <MonthlyAwardsHistoryCard
                  history={season.monthlyAwards!.history}
                  onSelectPlayer={(pid) => openPlayerById(pid)}
                />
              )}

            {/* Concrete Other-4-League Personal Leaderboards (Scorers / Assisters / Ratings) */}
            {!isViewingUserLeague &&
              (viewedBgTopScorers.length > 0 || viewedBgTopRatings.length > 0) && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {[
                    {
                      title: `${viewedLeagueMeta.koreanName} 득점 TOP 6`,
                      list: viewedBgTopScorers,
                      fmt: (s: PlayerSeasonStats) => `${s.goals}골`,
                    },
                    {
                      title: `${viewedLeagueMeta.koreanName} 도움 TOP 6`,
                      list: viewedBgTopAssisters,
                      fmt: (s: PlayerSeasonStats) => `${s.assists}도움`,
                    },
                    {
                      title: `${viewedLeagueMeta.koreanName} 평점 TOP 6`,
                      list: viewedBgTopRatings,
                      fmt: (s: PlayerSeasonStats) => s.avgRating.toFixed(2),
                    },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className="rounded-lg border border-line bg-panel p-3.5 space-y-2"
                    >
                      <div className="hud-title hud-title--gold text-xs">{col.title}</div>
                      <div className="space-y-1 text-xs">
                        {col.list.map((s, idx) => (
                          <div
                            key={`${col.title}-${s.teamId}-${s.playerId}`}
                            className="flex items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5 tabular-nums"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-4 shrink-0 text-[11px] text-slate-500">
                                {idx + 1}
                              </span>
                              <PlayerNameButton
                                onClick={() => openPlayerById(s.playerId, s)}
                                className="font-semibold text-slate-100"
                              >
                                {s.playerName}
                              </PlayerNameButton>
                              <span className="text-[11px] text-slate-500 shrink-0">
                                ({s.teamShortName})
                              </span>
                            </div>
                            <span className="font-bold text-emerald-300 shrink-0">
                              {col.fmt(s)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            {/* 5대 리그 챔피언스리그 진출 20팀 + 리그/컵 우승/득점왕 요약 */}
            <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
              <div className="hud-title text-sm">
                리그별 UCL 진출 팀 · 컵 우승 · 득점왕
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {uclQualifiedByLeague.map((entry) => {
                  const isMine = entry.leagueId === season.leagueId;
                  const bg = isMine ? null : season.otherLeagues?.[entry.leagueId];
                  const cupObj = isMine ? season.cup : bg?.cup;
                  const cupChampId = cupObj?.championTeamId ?? null;
                  const cupChampName = cupChampId
                    ? (isMine
                        ? clubsById[cupChampId]?.shortName
                        : bg?.clubs.find((c) => c.id === cupChampId)?.shortName) ?? cupChampId
                    : null;
                  const statsSource = isMine
                    ? season.allPlayerStats
                    : (bg?.playerStats ?? {});
                  const topScorer = Object.values(statsSource)
                    .filter((s) => s.goals > 0)
                    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)[0];

                  return (
                    <div
                      key={entry.leagueId}
                      className="rounded-md bg-canvas p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5 text-[11px] font-bold text-emerald-300">
                        <span className="break-keep">{entry.leagueKoreanName}</span>
                        {cupChampName && (
                          <span className="hud-chip border-amber-400/30 bg-amber-500/15 text-amber-300">
                            컵 우승 {cupChampName}
                          </span>
                        )}
                      </div>
                      {entry.teams.map((c, idx) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setInspectedClub({
                              club: c,
                              leagueId: entry.leagueId,
                            })
                          }
                          className="flex min-h-8 w-full items-center justify-between gap-2 text-left text-[11px] text-slate-300 transition-colors duration-150 hover:text-white cursor-pointer"
                        >
                          <span
                            className={`break-keep ${
                              c.isUser ? 'font-bold text-emerald-300' : ''
                            }`}
                          >
                            {idx + 1}. {c.name}
                          </span>
                          <span className="shrink-0 text-slate-500">
                            {c.shortName}
                          </span>
                        </button>
                      ))}
                      {topScorer && (
                        <div className="pt-1.5 mt-1 border-t border-line flex items-center justify-between gap-1 text-[11px]">
                          <span className="text-slate-500 shrink-0">득점왕</span>
                          <PlayerNameButton
                            onClick={() => openPlayerById(topScorer.playerId, topScorer)}
                            className="font-bold text-amber-200"
                          >
                            {topScorer.playerName}
                          </PlayerNameButton>
                          <span className="tabular-nums text-emerald-300 shrink-0">
                            {topScorer.goals}골
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <TeamAnalyticsTab
            teamAnalytics={leagueTeamAnalytics}
            squadRows={leagueSquadRows}
            clubName={`${state.userClub.name} (${league.koreanName})`}
            onSelectPlayer={(playerId) => openPlayerById(playerId)}
          />
        </div>
      )}

      {/* TAB 3: DOMESTIC CUP BRACKET & STATS */}
      {mainTab === 'cup' && (
        <div className="space-y-5">
          {season.cup ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5">
                <div className="flex min-w-0 items-center gap-4">
                  <PixelTrophySvg
                    variant={getDomesticCupTrophyVariant(season.leagueId)}
                    size={56}
                    animate={wonCup}
                  />
                  <div className="min-w-0">
                    <div className="hud-eyebrow text-amber-300">
                      {season.cup.meta.name}
                    </div>
                    <h2 className="font-display break-keep text-xl sm:text-2xl font-bold text-white">
                      {season.cup.meta.koreanName} 최종 결과{'\u00A0'}·{' '}
                      <span className="whitespace-nowrap text-emerald-300">
                        {getUserCupResultLabel(season.cup, USER_CLUB_ID)}
                      </span>
                    </h2>
                  </div>
                </div>
              </div>

              <CupBracketView
                cup={season.cup}
                clubs={season.clubs}
                leagueId={season.leagueId}
                onSelectMatch={(m) => {
                  setInspectedTie(null);
                  setInspectedMatch(m);
                }}
              />

              {cupTeamAnalytics && season.userCupMatchHistory.length > 0 && (
                <TeamAnalyticsTab
                  teamAnalytics={cupTeamAnalytics}
                  squadRows={cupSquadRows}
                  clubName={`${state.userClub.name} (${season.cup.meta.koreanName})`}
                  onSelectPlayer={(playerId) => openPlayerById(playerId)}
                />
              )}
            </>
          ) : (
            <div className="empty-state">
              컵 대회 기록 없음
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CHAMPIONS LEAGUE FULL PERSISTENT ARCHIVE */}
      {mainTab === 'ucl' && (
        <div className="space-y-5">
          {season.ucl ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-sky-500/30 bg-ucl p-4 sm:p-5">
                <div className="flex min-w-0 items-center gap-4">
                  <PixelTrophySvg variant="ucl" size={60} animate={wonUcl} />
                  <div className="min-w-0">
                    <h2 className="font-display break-keep text-xl sm:text-2xl font-bold text-white">
                      내 팀 최종 성적:{' '}
                      <span className="whitespace-nowrap text-emerald-300">
                        {getUserUclResultLabel(season.ucl, USER_CLUB_ID)}
                      </span>
                    </h2>
                    <p className="break-keep text-xs tabular-nums text-slate-400 mt-0.5">
                      우승팀:{' '}
                      <strong className="text-amber-300">
                        {season.ucl.championTeamId
                          ? uclClubsById[season.ucl.championTeamId]?.name ?? '-'
                          : '진행 중'}
                      </strong>
                      {season.ucl.userLeaguePhaseRank &&
                        ` · 리그 페이즈 ${season.ucl.userLeaguePhaseRank}위`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Authentic UCL Bracket Tree */}
              <UclBracketTree
                ucl={season.ucl}
                clubsById={uclClubsById}
                onSelectTie={(tie) => {
                  setInspectedMatch(null);
                  setInspectedTie(tie);
                }}
              />

              {/* UCL 36-Team Final Swiss Standings */}
              <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="hud-title text-sm">
                    UCL 리그 페이즈 최종 순위 (구단을 누르면 스쿼드)
                  </h3>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums">
                    <span className="text-emerald-400">1~8위 16강 직행</span>
                    <span className="text-amber-400">9~24위 플레이오프</span>
                    <span className="text-rose-400">25~36위 탈락</span>
                  </div>
                </div>
                <div className="max-h-96 overflow-x-auto overflow-y-auto overscroll-contain touch-pan-y">
                  <table className="w-full text-left text-xs tabular-nums">
                    {/* phones drop 무 and 패 like the other standings, so 득실 and 승점 are on the screen */}
                    <thead className="sticky top-0 bg-panel border-b border-line text-[11px] text-slate-400">
                      <tr>
                        <th className="py-2 px-2 whitespace-nowrap">#</th>
                        <th className="py-2 px-2 whitespace-nowrap">구단</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">경기</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">승</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap max-sm:hidden">무</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap max-sm:hidden">패</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">득실</th>
                        <th className="py-2 px-2 text-center whitespace-nowrap">승점</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {season.ucl.standings.map((row, idx) => (
                        <tr
                          key={row.teamId}
                          onClick={() => {
                            const c = uclClubsById[row.teamId];
                            if (c) setInspectedClub({ club: c });
                          }}
                          className={`cursor-pointer transition-colors ${
                            idx < 8
                              ? 'border-l-2 border-l-emerald-400'
                              : idx < 24
                                ? 'border-l-2 border-l-amber-400'
                                : 'border-l-2 border-l-rose-500/70'
                          } ${
                            row.isUser
                              ? 'bg-emerald-500/10 font-bold text-white hover:bg-emerald-500/15'
                              : 'text-slate-300 hover:bg-hover/40'
                          }`}
                        >
                          <td className="py-1.5 px-2 text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 px-2 break-keep leading-tight hover:text-sky-300">{row.teamName}</td>
                          <td className="py-1.5 px-1.5 text-center">{row.played}</td>
                          <td className="py-1.5 px-1.5 text-center">{row.won}</td>
                          <td className="py-1.5 px-1.5 text-center max-sm:hidden">{row.drawn}</td>
                          <td className="py-1.5 px-1.5 text-center max-sm:hidden">{row.lost}</td>
                          <td className="py-1.5 px-1.5 text-center">
                            {row.goalDifference >= 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-1.5 px-2 text-center font-bold text-white">
                            {row.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* UCL Leaders */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {[
                  { title: 'UCL 득점 순위', list: uclLeaders.scorers, fmt: (s: PlayerSeasonStats) => `${s.goals}골` },
                  { title: 'UCL 도움 순위', list: uclLeaders.assisters, fmt: (s: PlayerSeasonStats) => `${s.assists}도움` },
                  { title: 'UCL 평점 순위', list: uclLeaders.ratings, fmt: (s: PlayerSeasonStats) => s.avgRating.toFixed(2) },
                ].map((col) => (
                  <div
                    key={col.title}
                    className="rounded-lg border border-line bg-panel p-4 space-y-2"
                  >
                    <h4 className="hud-title hud-title--gold text-xs">{col.title}</h4>
                    <div className="space-y-1 text-xs">
                      {col.list.map((s, idx) => (
                        <div
                          key={`${s.teamId}-${s.playerId}`}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left tabular-nums ${
                            s.isUserTeam
                              ? 'bg-emerald-500/10 font-bold text-white'
                              : 'bg-canvas text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-4 shrink-0 text-[11px] text-slate-500">
                              {idx + 1}.
                            </span>
                            {(() => {
                              const nat = getPlayerNationalityMeta(s.playerId);
                              return nat ? (
                                <CountryFlagSvg
                                  code={nat.nationalityCode}
                                  nationality={nat.nationality}
                                  size="xs"
                                />
                              ) : null;
                            })()}
                            <PlayerNameButton
                              onClick={() => openPlayerById(s.playerId, s)}
                              className="font-semibold"
                            >
                              {s.playerName}
                            </PlayerNameButton>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              ({s.teamShortName})
                            </span>
                          </div>
                          <span className="font-bold text-sky-300 shrink-0">
                            {col.fmt(s)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {uclTeamAnalytics && season.userUclMatchHistory.length > 0 && (
                <TeamAnalyticsTab
                  teamAnalytics={uclTeamAnalytics}
                  squadRows={uclSquadRows}
                  clubName={`${state.userClub.name} (UEFA 챔피언스리그)`}
                  onSelectPlayer={(playerId) => openPlayerById(playerId)}
                />
              )}
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center space-y-3">
              <div className="flex justify-center">
                <PixelTrophySvg variant="ucl" size={56} />
              </div>
              <p className="break-keep text-sm font-bold text-white">
                {canStartUcl
                  ? '챔피언스리그가 아직 남아 있습니다.'
                  : (storyNoUclReason ??
                    '이번 시즌은 챔피언스리그에 나가지 못했습니다.')}
              </p>
              {canStartUcl && (
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={enterUclMode}
                    className="btn-ghost border-sky-400/45 px-5 py-2.5 text-xs text-sky-200 hover:bg-sky-500/10"
                  >
                    {isStoryMode
                      ? `${state.storyMode?.uclLabel ?? 'UCL 16강'} 도전하기`
                      : '챔피언스리그 도전하기'}
                  </button>
                  {!isStoryMode && (
                    <button
                      type="button"
                      onClick={skipUclToFinalSummary}
                      className="btn-ghost px-4 py-2.5 text-xs hover:border-amber-400/50 hover:text-amber-300"
                    >
                      UCL 자동진행 · 최종 결산
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FULL MATCH-BY-MATCH HISTORY LOG */}
      {mainTab === 'history' && (
        <div className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="hud-title text-sm tabular-nums">
                전체 경기 ({filteredHistory.length}경기)
              </h3>
              <p className="mt-1 break-keep text-xs text-slate-400">
                경기를 누르면 상세 기록
              </p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-md bg-canvas p-1">
              {(
                [
                  ['all', `전체 (${fullMatchEntries.length})`],
                  ['league', `리그 (${season.userMatchHistory.length})`],
                  ['cup', `자국 컵 (${season.userCupMatchHistory.length})`],
                  ['ucl', `UCL (${season.userUclMatchHistory.length})`],
                ] as [HistoryFilter, string][]
              ).map(([fid, flabel]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setHistoryFilter(fid)}
                  className={`min-h-9 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-bold tabular-nums cursor-pointer transition-colors duration-150 ${
                    historyFilter === fid
                      ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {flabel}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="empty-state">
              이 대회에서 치른 경기 없음
            </p>
          ) : (
            <div className="space-y-1.5">
              {filteredHistory.map(({ summary: m, raw }, idx) => (
                <button
                  key={`${m.label}-${idx}`}
                  type="button"
                  disabled={!raw}
                  onClick={() => {
                    if (!raw) return;
                    setInspectedTie(null);
                    setInspectedMatch(raw);
                  }}
                  className="flex w-full flex-wrap items-center justify-between gap-2 rounded-md border border-transparent bg-canvas px-3 py-2.5 text-left text-xs transition-colors duration-150 hover:border-emerald-500/45 hover:bg-hover cursor-pointer disabled:cursor-default"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`hud-chip ${
                        m.competition === 'ucl'
                          ? 'border-sky-400/30 bg-sky-500/20 text-sky-300'
                          : m.competition === 'cup' ? 'border-amber-400/30 bg-amber-500/20 text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {m.label}
                    </span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-black ${
                        m.outcome === 'W'
                          ? 'bg-emerald-500 text-slate-950'
                          : m.outcome === 'L'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-600 text-white'
                      }`}
                    >
                      {m.outcome === 'W' ? '승' : m.outcome === 'L' ? '패' : '무'}
                    </span>
                    <span className="min-w-0 break-keep font-bold text-white">
                      {historyVenueLabel(m)} · {m.opponentName}
                    </span>
                    {m.scorers.length > 0 && (
                      <span className="break-keep text-[11px] text-slate-400">
                        ⚽ {groupScorerEntries(m.scorers).join(', ')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-sm font-bold tabular-nums text-white shrink-0">
                    <span>
                      {m.userGoals} - {m.oppGoals}
                    </span>
                    {m.note && (
                      <span className="whitespace-nowrap rounded border border-purple-400/40 bg-purple-500/20 px-1.5 py-0.5 text-[11px] font-bold text-purple-200">
                        {m.note}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      </div>

      {/* Club Squad Modal (Formation default ↔ List toggle) */}
      <ClubSquadModal
        club={inspectedClub?.club ?? null}
        roster={
          inspectedClub
            ? resolveClubRoster({
                clubId: inspectedClub.club.id,
                club: inspectedClub.club,
                leagueId: inspectedClub.leagueId,
                season,
                userStarters: state.starters,
                userBench: state.bench,
              })
            : []
        }
        starters={
          inspectedClub?.club.id === USER_CLUB_ID ? state.starters : undefined
        }
        bench={
          inspectedClub?.club.id === USER_CLUB_ID ? state.bench : undefined
        }
        formation={
          inspectedClub?.club.id === USER_CLUB_ID ? state.formation : undefined
        }
        tactic={
          inspectedClub?.club.id === USER_CLUB_ID
            ? state.defaultTactic
            : undefined
        }
        managerOverride={
          inspectedClub?.club.id === USER_CLUB_ID
            ? {
                name: state.manager.name || '내 감독',
                traitId: state.manager.traitId,
                avatar: state.manager.avatar,
              }
            : null
        }
        defaultViewMode="formation"
        statsMap={
          inspectedClub?.leagueId && inspectedClub.leagueId !== season.leagueId
            ? mergePlayerStatsMaps(
                season.otherLeagues?.[inspectedClub.leagueId]?.playerStats ?? {},
                season.otherLeagues?.[inspectedClub.leagueId]?.cupPlayerStats ?? {},
                season.uclPlayerStats,
              )
            : combinedStatsMap
        }
        staffCoachId={
          inspectedClub?.club.id === USER_CLUB_ID
            ? (season.staffCoach?.hiredCoachId ?? null)
            : null
        }
        conditionMap={season.playerConditions}
        onSelectPlayer={(player) => {
          setInspectedClub(null);
          openPlayerById(player.id);
        }}
        onClose={() => setInspectedClub(null)}
      />

      {/* Match / UCL Tie Detail Modal */}
      <MatchDetailModal
        key={inspectedTie?.id ?? inspectedMatch?.fixtureId ?? 'summary-match-detail'}
        match={inspectedMatch}
        tie={inspectedTie}
        clubsById={uclClubsById}
        onSelectPlayer={(playerId) => openPlayerById(playerId)}
        findReport={(m) => findStoredMatchReport(m, season)}
        onClose={() => {
          setInspectedMatch(null);
          setInspectedTie(null);
        }}
      />

      {/* Player Detail Modal with Competition Breakdown */}
      {inspectedPlayer && (() => {
        const resolved = resolvePlayerById({
          playerId: inspectedPlayer.playerId,
          starters: state.starters,
          bench: state.bench,
          season,
          fallbackStats: inspectedPlayer.fallbackStats,
        });
        const breakdown = buildPlayerCompetitionBreakdown(
          inspectedPlayer.playerId,
          season,
          inspectedPlayer.fallbackStats,
        );
        const starterIdx = resolved
          ? state.starters.findIndex((p) => p?.id === resolved.id)
          : -1;
        const isUserBench =
          starterIdx < 0 &&
          Boolean(resolved && state.bench.some((p) => p?.id === resolved.id));
        const isUserPlayer = starterIdx >= 0 || isUserBench;
        const matchedSlotSynergy =
          starterIdx >= 0
            ? (chemistry.slotSynergies?.[starterIdx] ?? null)
            : null;
        const matchedSlotSubPos =
          starterIdx >= 0
            ? FORMATIONS[state.formation]?.slots[starterIdx]?.subPosition
            : undefined;
        return (
          <PlayerDetailModal
            player={resolved}
            slotSubPosition={matchedSlotSubPos}
            slotSynergy={matchedSlotSynergy}
            managerTraitId={isUserPlayer ? state.manager.traitId : null}
            seasonStats={breakdown.total}
            competitionStats={breakdown}
            condition={
              resolved ? (season.playerConditions?.[resolved.id] ?? null) : null
            }
            onClose={() => setInspectedPlayer(null)}
          />
        );
      })()}

      {/* v11.1.0: Pixel-Art Trophy Cabinet Modal */}
      <TrophyCabinetModal
        open={trophyCabinetOpen}
        onClose={() => setTrophyCabinetOpen(false)}
        clubName={state.userClub.name}
        leagueId={season.leagueId}
        cupName={season.cup?.meta.koreanName ?? '자국 컵'}
        items={liveTrophyItems}
        currentSeasonNumber={currentSeasonNumber as 1 | 2 | 3}
        theme={resolveEquippedCabinet(legacyState.mastery)}
        relics={resolveShownRelics(legacyState.mastery)}
      />

      {/* v11.1.0: Season Bridge Pixel Story & Harvest Showcase Modal (S1->S2 / S2->S3) */}
      {bridgeStoryOpen &&
        currentSeasonNumber < 3 &&
        (() => {
          const allSquad: Player[] = [...state.starters, ...state.bench].filter(
            (p): p is Player => p !== null,
          );
          const thisSeasonSet = new Set(thisSeasonAwakenedIds);
          const awakenedHighlights = allSquad
            .filter((p) => Boolean(p.awakening) && thisSeasonSet.has(p.id))
            .map((p) => ({
              playerId: p.id,
              playerName: p.name,
              position: p.position,
              originalOvr: p.awakening!.originalOvr,
              afterOvr: p.awakening!.originalOvr + p.awakening!.ovrGain,
              ovrGain: p.awakening!.ovrGain,
            }));

          const userStatsList = Object.values(
            projectStatsMapForClub(combinedStatsMap, USER_CLUB_ID),
          ).filter((s) => s.appearances > 0);
          const topAce = selectSeasonTeamAce(userStatsList);

          const priorSnaps = (state.dynasty?.seasonSnapshots ?? []).filter(
            (s) => s.seasonNumber < currentSeasonNumber,
          );
          const priorLeagueTitles = priorSnaps.filter(
            (s) => s.isLeagueChampion,
          ).length;
          const priorUclTitles = priorSnaps.filter((s) => s.uclWon).length;
          const uclRunnerUpNow = Boolean(
            season.ucl?.completed &&
              !wonUcl &&
              getUserUclResultLabel(season.ucl, USER_CLUB_ID) === '준우승',
          );
          const retiringCandidate =
            [...allSquad]
              .filter((p) => !p.isLegend && (p.age ?? 25) >= 34)
              .sort((a, b) => (b.age ?? 0) - (a.age ?? 0) || b.ovr - a.ovr)[0] ??
            null;
          const badges: string[] = [];
          if (isTreble) badges.push('트레블');
          else if (finalRank === 1 && wonCup) badges.push('리그·컵 더블');
          else if (finalRank === 1) badges.push(`${league.koreanName} 우승`);
          if (wonUcl && !isTreble) badges.push('챔피언스리그 우승');
          if (finalRank === 1 && userRow && userRow.lost === 0) {
            badges.push('무패 우승');
          }
          if (globalAwards?.ballonDorWinner?.stats.isUserTeam) {
            badges.push(`${isStoryMode ? '시즌 최우수 선수' : '발롱도르'} (${globalAwards.ballonDorWinner.stats.playerName})`);
          }
          if (awakenedHighlights.length > 0) {
            badges.push(`각성 ${awakenedHighlights.length}명`);
          }

          return (
            <SeasonBridgeStoryModal
              open={bridgeStoryOpen}
              onClose={() => setBridgeStoryOpen(false)}
              onProceedToOffseason={() => {
                setBridgeStoryOpen(false);
                enterDynastyOffseason();
              }}
              seasonNumber={currentSeasonNumber as 1 | 2}
              userClub={state.userClub}
              managerName={state.manager.name}
              managerAvatar={state.manager.avatar}
              leagueKoreanName={league.koreanName}
              finalLeagueRank={finalRank}
              leaguePoints={userRow?.points ?? 0}
              leagueRecord={
                userRow
                  ? `${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패`
                  : ''
              }
              leagueLosses={userRow?.lost ?? 0}
              cupResultLabel={
                season.cup
                  ? getUserCupResultLabel(season.cup, USER_CLUB_ID)
                  : '미참가'
              }
              cupWon={wonCup}
              uclResultLabel={
                season.ucl
                  ? getUserUclResultLabel(season.ucl, USER_CLUB_ID)
                  : '미진출'
              }
              uclWon={wonUcl}
              uclRunnerUp={uclRunnerUpNow}
              isTreble={isTreble}
              seasonScore={score?.totalScore ?? 0}
              seasonGrade={score?.grade ?? 'A'}
              priorLeagueTitles={priorLeagueTitles}
              priorUclTitles={priorUclTitles}
              seasonTrophies={thisSeasonTrophies}
              thisSeasonAwakened={awakenedHighlights}
              topAceSummary={
                topAce
                  ? {
                      name: topAce.playerName,
                      position: topAce.position,
                      appearances: topAce.appearances,
                      goals: topAce.goals,
                      assists: topAce.assists,
                      avgRating: topAce.avgRating,
                      cleanSheets: topAce.cleanSheets,
                    }
                  : null
              }
              highlightBadges={badges}
              retiringCandidate={retiringCandidate}
              story={isStoryMode ? undefined : collectSeasonBridgeStory({ season, dynasty: state.dynasty, squad: allSquad, clubTier: state.clubTier })}
            />
          );
        })()}

      {phoneTarget && <ManagerPhoneSheet target={phoneTarget} onClose={() => setPhoneTarget(null)} />}
    </div>
  );
}
