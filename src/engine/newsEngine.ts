import {
  ADAPTING_FLOP_TEMPLATES,
  BIG_WIN_TEMPLATES,
  BOSMAN_BUYOUT_TEMPLATES,
  COMMERCIAL_EVENT_TEMPLATES,
  COMMERCIAL_NO_DEAL_TEMPLATES,
  COMMUNITY_HANDLES,
  DRAMATIC_COMEBACK_TEMPLATES,
  FA_CONTRACT_DRAMA_TEMPLATES,
  FINAL_ROUND_TEMPLATES,
  FREE_AGENT_SIGNING_TEMPLATES,
  GOLDEN_RACE_TEMPLATES,
  josa,
  KEEPER_HERO_TEMPLATES,
  LOSS_TEMPLATES,
  NORMAL_MATCH_TEMPLATES,
  OWN_STAR_LEFT_TEMPLATES,
  RIVAL_BETRAYAL_TEMPLATES,
  RIVAL_SLUMP_TEMPLATES,
  SQUAD_EXODUS_TEMPLATES,
  TACTICS_ALERT_TEMPLATES,
  TICKET_SELLOUT_TEMPLATES,
  TICKET_SLUMP_TEMPLATES,
  TITLE_RACE_TEMPLATES,
  TOUCHLINE_TACTICS_TEMPLATES,
  TRAINING_AND_VET_TEMPLATES,
  TRANSFER_DEAL_TEMPLATES,
  UNSUNG_HERO_TEMPLATES,
  WORLD_BIG_TRANSFER_TEMPLATES,
  WORLD_FREE_AGENT_TEMPLATES,
  YOUTH_DEBUT_TEMPLATES,
  type CommunityPostTemplate,
  type CommunityTemplateContext,
} from '../data/newsTemplates';
import { formatFormationShort, formatFormationText } from '../data/formations';
import { isAwakeningRecordFromSeason } from './awakeningEngine';
import { isContractNewsRound, isRivalClub, isWorthyRivalBetrayal } from './offseasonEngine';
import type {
  AiOffseasonTransferLog,
  CommercialNewsCue,
  CommunityBoardPost,
  DepartedCorePlayerRecord,
  DynastySeasonSnapshot,
  MatchdayRevenueBreakdown,
  RivalBetrayalTransferEvent,
  SeasonNewsFeedState,
  SeasonNewsItem,
} from '../types/dynasty';
import type {
  AcademyGrowthEvent,
  AwakeningPremonitionRecord,
  FaDramaShockEvent,
  FormationId,
  OtherLeagueSeasonState,
  RecentMarketNewsCue,
  SeasonState,
  TacticalAdaptationState,
  TransferHistoryEntry,
  UpcomingTransferHintState,
} from '../types/game';
import type {
  Club,
  Fixture,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
  TacticId,
} from '../types/league';
import type { Player, Position } from '../types/player';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';
import {
  buildTitleRaceStories,
  createUsedTemplateTracker,
  mergeUsedNewsTemplateIds,
} from './cupTitleRaceNews';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { TACTICS } from './tacticEngine';
import { evaluateTacticalExposure } from './tacticalAdaptationEngine';
import { getClubCoreAceIds, getNextTransferWindowRound } from './transferEngine';
import {
  getRivalBetrayalNewsKey,
  getWorldTransferNewsKey,
  isTransferNewsTimely,
  mergePublishedTransferNewsKeys,
} from './transferNewsTiming';
import { formatManagerTitle } from '../utils/managerTitle';
import { josaOf } from '../utils/josa';

const NEWS_ENGINE_SCHEMA_VERSION = 'v3';
const MAX_STORED_NEWS_ITEMS = 16;
const MAX_STORED_COMMUNITY_POSTS = 16;

/** Fictional outlets: in-game stories are never credited to real media. */
const MEDIA_OUTLETS: Record<LeagueId, readonly string[]> = {
  epl: ['프리미어 데일리', '잉글리시 풋볼 위클리', '킥오프 리포트'],
  laliga: ['라리가 인사이드', '마드리드 스포츠 일보', '이베리아 풋볼'],
  seriea: ['칼초 데일리', '세리에 위클리', '밀라노 스포츠 저널'],
  bundesliga: ['분데스 리포트', '라인 풋볼 차이퉁', '독일 축구 위클리'],
  ligue1: ['리그1 인사이드', '파리 스포츠 데일리', '프로방스 풋볼 위클리'],
};

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick<T>(arr: readonly T[], seed: string): T {
  return arr[stableHash(seed) % arr.length];
}

function pickDistinctHandles(seed: string, count: number): string[] {
  const out: string[] = [];
  let step = 0;
  while (out.length < count && step < 60) {
    const h = pick(COMMUNITY_HANDLES, `${seed}-h-${step}`);
    if (!out.includes(h)) out.push(h);
    step += 1;
  }
  return out;
}

const templateFits = (t: CommunityPostTemplate, ctx: CommunityTemplateContext): boolean =>
  !t.fits || t.fits(ctx);

function pickUnusedTemplate(
  pool: readonly CommunityPostTemplate[],
  usedIds: Set<string>,
  seed: string,
  ctx: CommunityTemplateContext,
): CommunityPostTemplate {
  // v12.66: a template written for a win or a home game is only offered when that is what happened.
  // v12.91.0: every pool keeps a post without conditions, so a post that is not true is never the way out.
  const fitting = pool.filter((t) => templateFits(t, ctx));
  const neutral = pool.filter((t) => !t.fits);
  const usable = fitting.length > 0 ? fitting : neutral.length > 0 ? neutral : pool;
  const fresh = usable.filter((t) => !usedIds.has(t.id));
  const candidates = fresh.length > 0 ? fresh : usable;
  return pick(candidates, seed);
}

/**
 * Our best-rated player of a match. The match MOM can belong to the opponent, and an article
 * about our club must not praise him as one of ours.
 */
interface MatchHero {
  id: string;
  name: string;
  rating: number;
  /** the official MOM of the match is one of ours */
  isOfficialMom: boolean;
  /** false once the record shows he came on or went off; unknown on saves without ratings */
  playedFull?: boolean;
  isGk?: boolean;
}

function ourMatchHero(res: MatchResult): MatchHero {
  const ratings = res.playerRatings ?? [];
  const mom = ratings.find((r) => r.playerId === res.momPlayerId);
  const best =
    mom && mom.teamId !== USER_CLUB_ID
      ? ratings
          .filter((r) => r.teamId === USER_CLUB_ID)
          .sort((a, b) => b.rating - a.rating)[0]
      : undefined;
  const hero = best ?? mom;
  if (!hero) {
    return { id: res.momPlayerId, name: res.momPlayerName, rating: res.momRating, isOfficialMom: false };
  }
  const wentOff = res.events.some(
    (ev) => ev.type === 'sub' && ev.teamId === USER_CLUB_ID && ev.subOutName === hero.playerName,
  );
  return {
    id: hero.playerId,
    name: hero.playerName,
    rating: hero.rating,
    isOfficialMom: !best && hero.teamId === USER_CLUB_ID,
    playedFull: !hero.isSub && !wentOff && hero.minutesPlayed >= 90,
    isGk: hero.position === 'GK',
  };
}

/** v12.91.0: a player who had no club — the engines file the seller as one of these */
function isClublessLabel(clubName: string | undefined): boolean {
  return !clubName || clubName === 'FA' || clubName.includes('자유계약') || clubName.includes('무소속');
}

/** Shield colour of a club nobody can place (a free agent, a club outside the five leagues) */
const NEUTRAL_CLUB_COLOR = '#64748b';

function instantiateCommunityPost(params: {
  template: CommunityPostTemplate;
  ctx: CommunityTemplateContext;
  id: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl' | 'offseason';
  topicKey: string;
  seed: string;
}): CommunityBoardPost {
  const { template, ctx, id, round, competition, topicKey, seed } = params;
  const rawComments = template.comments(ctx);
  const handles = pickDistinctHandles(seed, rawComments.length + 1);
  const hotBoost = template.hotWeight === 2 ? 1.55 : 1;

  return {
    id,
    round,
    competition,
    boardTag: template.boardTag,
    title: template.title(ctx),
    author: handles[0] ?? 'ㅇㅇ(223.38)',
    body: template.body(ctx),
    views: Math.round((2350 + (stableHash(`${seed}-v`) % 4400)) * hotBoost),
    upvotes: Math.round((115 + (stableHash(`${seed}-u`) % 240)) * hotBoost),
    downvotes: 7 + (stableHash(`${seed}-d`) % 42),
    comments: rawComments.map((rc, idx) => ({
      author: handles[idx + 1] ?? pick(COMMUNITY_HANDLES, `${seed}-cm-${idx}`),
      text: rc.text,
      likes: Math.round((52 + (stableHash(`${seed}-l-${idx}`) % 195)) * (idx === 0 ? 1.25 : 1)),
      ...(rc.isReply ? { isReply: true } : {}),
    })),
    topicKey,
    templateId: template.id,
  };
}

export function createInitialNewsFeedState(): SeasonNewsFeedState {
  return {
    items: [],
    communityPosts: [],
    lastGeneratedKey: '',
    unreadCount: 0,
    usedTemplateIds: [],
  };
}

export interface GenerateRoundNewsParams {
  prevFeed?: SeasonNewsFeedState;
  seasonNumber: number;
  round: number;
  totalRounds: number;
  competition: 'league' | 'cup' | 'ucl';
  leagueId: LeagueId;
  userClubName: string;
  userClubPrimaryColor?: string;
  formation: FormationId;
  activeTactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  clubs: Club[];
  aiRosters: Record<string, Player[]>;
  standings: StandingRow[];
  transferWindows: readonly number[];
  completedWindows: number[];
  lastUserMatch: MatchResult | null;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  tacticalAdaptation?: TacticalAdaptationState;
  /** Exposure mitigation sources so news never warns about an exposure the match engine does not apply */
  exposureStaffCoachId?: import('../types/game').StaffCoachId | null;
  exposureManagerTraitId?: import('../types/game').ManagerTraitId | null;
  focusedDevelopmentPlayerIds?: string[];
  awakeningProgressByPlayerId?: Record<string, number>;
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  playerAdaptationMatches?: Record<string, number>;
  recentUserTrades?: TransferHistoryEntry[];
  recentAiTransfers?: AiOffseasonTransferLog[];
  rivalBetrayalEvents?: RivalBetrayalTransferEvent[];
  youthGraduateIds?: string[];
  dynastyUsedTemplateIds?: string[];
  /** v11.3.0: League fixtures (title-race six-pointer previews / pre-round table reconstruction) */
  fixtures?: Fixture[];
  /** v11.4.0: Live matchday/ticket revenue & attendance metrics */
  matchdayBreakdown?: MatchdayRevenueBreakdown;
  /** v11.4.0: Pending commercial/sponsor decision news cues */
  pendingCommercialNews?: CommercialNewsCue[];
  /** v11.4.0: Outgoing transfers/sales count this season */
  seasonTurnoverCount?: number;
  /** v11.4.0: Departed original/core players for severe fan-exodus news */
  departedCorePlayers?: DepartedCorePlayerRecord[];
  /** v11.4.2: Active UCL tournament state for full knockout/final/big-match UCL news */
  ucl?: UclTournamentState | null;
  /** v11.4.2: Background Big-5 leagues for verifying a player's current actual club before reporting */
  otherLeagues?: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  /** v12.4.0: Pre-seeded upcoming transfer bargain & big-club mega offer hints (100% synced with market) */
  upcomingTransferHints?: UpcomingTransferHintState | null;
  /** v12.4.0: Homegrown academy residual growth & supernova breakthrough events */
  academyGrowthEvents?: readonly AcademyGrowthEvent[];
  /** v12.4.0: Recent youth call-up, 6-month loan-in, and big cash sale cues */
  recentMarketNewsCues?: readonly RecentMarketNewsCue[];
  /** v12.5.0: Pre-seeded big-club locker-room fallout FA shock schedule */
  faDramaShockHints?: readonly FaDramaShockEvent[];
  /** v12.91.0: the players whose contracts really run out this summer (settled late in the season, read again by the offseason) */
  expiringContractIds?: readonly string[];
  /** v12.91.0: ours who were hurt in `lastUserMatch` (from the condition records, not guessed from the events) */
  injuredInLastMatch?: readonly string[];
  /** v12.91.0: still in the domestic cup / league, cup and Europe all still possible / a trophy won on this run */
  cupAlive?: boolean;
  trebleAlive?: boolean;
  hasTrophies?: boolean;
}

/**
 * Computes a monotonically advancing step number for UCL news generation so that
 * League Phase (1..8), Playoff (9..10), R16 (11..12), QF (13..14), SF (15..16),
 * Final preview (17), and Final completion (18) each trigger fresh news cleanly.
 */
export function computeUclNewsStep(ucl: UclTournamentState | null | undefined): number {
  if (!ucl) return 0;
  const lp = Math.max(0, ucl.leaguePhaseRound ?? 0);
  if (ucl.stage === 'special_transfer' || ucl.stage === 'league_phase') {
    return lp;
  }
  /** Legs already played in one knockout round (0..2) */
  const countPlayedLegs = (ties: readonly UclKnockoutTie[] | undefined): number => {
    if (!ties || ties.length === 0) return 0;
    const anyLeg1 = ties.some((t) => Boolean(t.leg1));
    const anyLeg2 = ties.some((t) => Boolean(t.leg2));
    return (anyLeg1 ? 1 : 0) + (anyLeg2 ? 1 : 0);
  };
  const finalTie = ucl.ties?.final?.[0];
  if (ucl.completed || finalTie?.leg1) {
    return 18;
  }
  if (ucl.stage === 'final' && finalTie) {
    return 17;
  }
  // v12.91.0: count only the legs of the round being played. Counting every knockout leg jumped the step
  // past the first leg from the round of 16 on, so its report was never written.
  const stageStep =
    ucl.stage === 'sf'
      ? 14 + countPlayedLegs(ucl.ties?.sf)
      : ucl.stage === 'qf'
        ? 12 + countPlayedLegs(ucl.ties?.qf)
        : ucl.stage === 'r16'
          ? 10 + countPlayedLegs(ucl.ties?.r16)
          : 8 + countPlayedLegs(ucl.ties?.playoff);
  return Math.max(lp, stageStep);
}

const UCL_STAGE_NEWS_LABEL: Record<'playoff' | 'r16' | 'qf' | 'sf' | 'final', string> = {
  playoff: 'UCL 플레이오프',
  r16: 'UCL 16강',
  qf: 'UCL 8강',
  sf: 'UCL 4강',
  final: 'UCL 결승',
};

/** v12.91.0: what the UCL badge of an article says — the last round our club played, never the internal step number */
export function formatUclNewsRoundLabel(ucl: UclTournamentState): string {
  // A club outside the Champions League follows it from home: its news is dated by the finished league
  if (ucl.userParticipated === false) return '리그 종료 뒤';
  for (const stage of ['final', 'sf', 'qf', 'r16', 'playoff'] as const) {
    const ours = (ucl.ties?.[stage] ?? []).some(
      (t) =>
        (t.teamAId === USER_CLUB_ID || t.teamBId === USER_CLUB_ID) &&
        (stage === 'final' || Boolean(t.leg1)),
    );
    if (ours) return UCL_STAGE_NEWS_LABEL[stage];
  }
  return `UCL ${Math.min(8, Math.max(1, ucl.leaguePhaseRound ?? 1))}R`;
}

/**
 * Generates varied, non-repetitive illustrated sports news articles (with pixel-art footballers,
 * transfer arrows, match scoreboards, training auras, veteran farewells) and a dedicated
 * the in-game football community board, with strict multi-round topic/template cooldowns.
 */
export function generateRoundNewsFeed(
  params: GenerateRoundNewsParams,
): SeasonNewsFeedState {
  const {
    prevFeed,
    seasonNumber,
    round,
    totalRounds,
    competition,
    leagueId,
    userClubName,
    userClubPrimaryColor = '#10b981',
    formation,
    activeTactic,
    starters,
    bench,
    clubs,
    aiRosters,
    standings,
    transferWindows,
    completedWindows,
    lastUserMatch,
    allPlayerStats,
    tacticalAdaptation,
    exposureStaffCoachId = null,
    exposureManagerTraitId = null,
    focusedDevelopmentPlayerIds = [],
    awakeningProgressByPlayerId = {},
    awakeningPremonitions = {},
    playerAdaptationMatches = {},
    recentUserTrades = [],
    recentAiTransfers = [],
    rivalBetrayalEvents = [],
    youthGraduateIds = [],
    dynastyUsedTemplateIds = [],
    fixtures,
    matchdayBreakdown,
    pendingCommercialNews = [],
    seasonTurnoverCount = 0,
    departedCorePlayers = [],
    ucl = null,
    otherLeagues,
    upcomingTransferHints = null,
    academyGrowthEvents = [],
    recentMarketNewsCues = [],
    faDramaShockHints = [],
    expiringContractIds,
    injuredInLastMatch = [],
    cupAlive,
    trebleAlive,
    hasTrophies,
  } = params;

  const genKey = `${NEWS_ENGINE_SCHEMA_VERSION}-s${seasonNumber}-${competition}-r${round}`;
  if (prevFeed && prevFeed.lastGeneratedKey === genKey) {
    return prevFeed;
  }

  // If upgrading from legacy feed (missing v3 prefix), discard stale repetitive entries cleanly
  const isLegacyFeed = Boolean(
    prevFeed && prevFeed.lastGeneratedKey && !prevFeed.lastGeneratedKey.startsWith(`${NEWS_ENGINE_SCHEMA_VERSION}-`),
  );
  const existingItems = isLegacyFeed ? [] : (prevFeed?.items ?? []);
  const existingPosts = isLegacyFeed ? [] : (prevFeed?.communityPosts ?? []);

  // Collect recently used topicKeys and dynasty-wide templateIds to suppress repetition across Seasons 1..3!
  const recentPostTopicKeys = new Set<string>(
    existingPosts
      .filter((p) => Math.abs(round - p.round) <= 4 && p.topicKey)
      .map((p) => p.topicKey!),
  );
  const recentPostTemplateIds = new Set<string>([
    ...dynastyUsedTemplateIds.slice(-140),
    ...(prevFeed?.usedTemplateIds ?? []).slice(-140),
    ...existingPosts
      .filter((p) => Math.abs(round - p.round) <= 14 && p.templateId)
      .map((p) => p.templateId!),
  ]);
  const recentNewsTopicKeys = new Set<string>(
    existingItems
      .filter((it) => Math.abs(round - it.round) <= 3 && it.topicKey)
      .map((it) => it.topicKey!),
  );
  const allSeenNewsTopicKeys = new Set<string>(
    existingItems.filter((it) => it.topicKey).map((it) => it.topicKey!),
  );
  // v11.5.0: transfer / rival-move articles are consumed exactly once per season. The rolling
  // item buffer above forgets old topic keys, so consumed keys are tracked separately.
  const publishedTransferNewsKeys = new Set<string>(
    isLegacyFeed ? [] : (prevFeed?.publishedTransferNewsKeys ?? []),
  );
  const newlyPublishedTransferNewsKeys: string[] = [];
  const transferNewsNow = { seasonNumber, round };

  const outlet = pick(MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl, `${genKey}-outlet`);
  const validSquad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const userRank = Math.max(
    1,
    standings.findIndex((r) => r.teamId === USER_CLUB_ID) + 1,
  );
  const userStandingRow = standings.find((r) => r.teamId === USER_CLUB_ID);
  const userPoints = userStandingRow?.points ?? 0;
  // fans and papers say the short name the screens use (압박 축구), not the textbook one (게겐프레싱)
  const tacShort = TACTICS[activeTactic]?.shortName ?? activeTactic;
  const tacName = `${tacShort} 축구`;

  const newItems: SeasonNewsItem[] = [];
  const newPosts: CommunityBoardPost[] = [];

  // Shared context builder helpers
  const closestRivalRow = standings
    .map((row, idx) => ({ row, rank: idx + 1 }))
    .filter(({ row }) => !row.isUser)
    .sort((a, b) => Math.abs(a.rank - userRank) - Math.abs(b.rank - userRank))[0];

  const isHome = lastUserMatch ? lastUserMatch.homeTeamId === USER_CLUB_ID : true;
  const uGoals = lastUserMatch
    ? isHome
      ? lastUserMatch.homeGoals
      : lastUserMatch.awayGoals
    : 1;
  const oGoals = lastUserMatch
    ? isHome
      ? lastUserMatch.awayGoals
      : lastUserMatch.homeGoals
    : 0;
  const oppId = lastUserMatch
    ? isHome
      ? lastUserMatch.awayTeamId
      : lastUserMatch.homeTeamId
    : closestRivalRow?.row.teamId ?? '';
  const oppName = clubsById.get(oppId)?.name ?? closestRivalRow?.row.teamName ?? '상대 팀';
  const oppRank = Math.max(1, standings.findIndex((r) => r.teamId === oppId) + 1);
  const scoreText = `${uGoals} - ${oGoals}`;

  const ourHero = lastUserMatch ? ourMatchHero(lastUserMatch) : null;
  const momPlayerObj =
    (ourHero && (validSquad.find((p) => p.id === ourHero.id) ?? validSquad.find((p) => p.name === ourHero.name))) ||
    validSquad[0];
  // The goal from the 85th minute on that put us ahead for good (a later one only adds to the lead)
  const lateUserGoals = (lastUserMatch?.events ?? [])
    .filter((ev) => ev.type === 'goal' && ev.teamId === USER_CLUB_ID && ev.minute >= 85)
    .sort((a, b) => a.minute - b.minute);
  const lateUserGoal =
    lateUserGoals[Math.max(0, oGoals - (uGoals - lateUserGoals.length))] ?? lateUserGoals[lateUserGoals.length - 1];

  // League top scorers / our top scorer / unsung hero
  const ourScorers = validSquad
    .map((p) => ({ p, st: allPlayerStats[p.id] }))
    .filter((x) => x.st && x.st.appearances >= 3)
    .sort((a, b) => (b.st!.goals - a.st!.goals) || (b.st!.avgRating - a.st!.avgRating));
  const ourTopScorer = ourScorers[0];

  const ourUnsungCandidates = validSquad
    .map((p) => ({ p, st: allPlayerStats[p.id] }))
    .filter(
      (x) =>
        x.st &&
        x.st.appearances >= 4 &&
        x.p.id !== ourTopScorer?.p.id &&
        (x.p.position === 'GK' || x.p.position === 'DF' || x.st.assists >= 3),
    )
    .sort((a, b) => (b.st!.avgRating - a.st!.avgRating));
  const unsungHero = ourUnsungCandidates[0];

  const aiTopScorers = Object.entries(aiRosters)
    .flatMap(([cid, roster]) => {
      const club = clubsById.get(cid);
      if (!club || club.isUser) return [];
      return roster
        .map((p) => ({ club, p, st: allPlayerStats[p.id] }))
        .filter((x) => x.st && x.st.goals >= 3);
    })
    .sort((a, b) => b.st!.goals - a.st!.goals);
  const rivalTopScorer = aiTopScorers[0];

  const nextWinRound = getNextTransferWindowRound(
    round,
    transferWindows,
    completedWindows,
    totalRounds,
  );
  const nearTransferWindow =
    competition === 'league' && nextWinRound !== null && nextWinRound - round <= 3;

  // v11.4.2: Build ground-truth current club lookup across user squad + league + otherLeagues
  // so stale transfer / betrayal logs NEVER report a player under an outdated club name.
  const actualClubNameByPlayerId = new Map<string, string>();
  for (const p of validSquad) {
    actualClubNameByPlayerId.set(p.id, userClubName);
  }
  for (const [cid, roster] of Object.entries(aiRosters)) {
    const club = clubsById.get(cid);
    if (!club || club.isUser) continue;
    for (const p of roster) {
      if (!actualClubNameByPlayerId.has(p.id)) {
        actualClubNameByPlayerId.set(p.id, club.name);
      }
    }
  }
  if (otherLeagues) {
    for (const bg of Object.values(otherLeagues)) {
      if (!bg?.aiRosters) continue;
      const bgClubs = new Map(bg.clubs.map((c) => [c.id, c.name]));
      for (const [cid, roster] of Object.entries(bg.aiRosters)) {
        const cname = bgClubs.get(cid);
        if (!cname) continue;
        for (const p of roster) {
          if (!actualClubNameByPlayerId.has(p.id)) {
            actualClubNameByPlayerId.set(p.id, cname);
          }
        }
      }
    }
  }

  const slumpThreshold = Math.max(10, Math.ceil(standings.length * 0.55));
  const slumpingAceClubs =
    competition === 'league' && round >= 7
      ? standings
          .map((row, idx) => ({ row, rank: idx + 1 }))
          .filter(({ row, rank }) => !row.isUser && rank >= slumpThreshold)
          .map(({ row, rank }) => {
            const roster = aiRosters[row.teamId] ?? [];
            const coreIds = getClubCoreAceIds(roster);
            const ace = roster.find((p) => coreIds.has(p.id));
            return ace ? { clubName: row.teamName, rank, ace } : null;
          })
          .filter((x): x is { clubName: string; rank: number; ace: Player } => Boolean(x))
      : [];

  const exposure = evaluateTacticalExposure({
    history: tacticalAdaptation?.history ?? [],
    formation,
    tactic: activeTactic,
    staffCoachId: exposureStaffCoachId,
    managerTraitId: exposureManagerTraitId,
  });

  // v12.91.0: every club in the news wears its own colour
  const clubColorByKey = new Map<string, string>();
  for (const c of [...clubs, ...Object.values(otherLeagues ?? {}).flatMap((bg) => bg?.clubs ?? [])]) {
    if (c.isUser || !c.primaryColor) continue;
    for (const key of [c.id, c.name, c.shortName]) {
      if (key && !clubColorByKey.has(key)) clubColorByKey.set(key, c.primaryColor);
    }
  }
  const clubColorOf = (clubNameOrId: string | undefined): string =>
    clubNameOrId === userClubName || clubNameOrId === USER_CLUB_ID
      ? userClubPrimaryColor
      : (clubNameOrId && clubColorByKey.get(clubNameOrId)) || NEUTRAL_CLUB_COLOR;

  const remainingRounds =
    competition === 'ucl'
      ? ucl && !ucl.completed && !ucl.userEliminatedAt
        ? 1
        : 0
      : Math.max(0, totalRounds - round);
  const oppTactic = lastUserMatch ? (isHome ? lastUserMatch.awayTactic : lastUserMatch.homeTactic) : undefined;
  const lastMatchRatings = lastUserMatch?.playerRatings ?? [];
  const playedLastMatch = (playerId: string | undefined): boolean | undefined =>
    playerId && lastMatchRatings.length > 0
      ? lastMatchRatings.some((r) => r.playerId === playerId && r.minutesPlayed > 0)
      : undefined;

  const formationText = formatFormationText(formation);
  const baseCtx: CommunityTemplateContext = {
    club: userClubName,
    opp: oppName,
    score: scoreText,
    rank: userRank,
    points: userPoints,
    round: competition === 'ucl' ? Math.min(8, lastUserMatch?.round ?? round) : round,
    inEurope: competition === 'ucl',
    uclKnockout: competition === 'ucl' && round > 8,
    mom: ourHero?.name ?? momPlayerObj?.name ?? '에이스',
    momRating: (ourHero?.rating ?? 7.8).toFixed(1),
    ...(lateUserGoal?.scorerName ? { lateScorer: lateUserGoal.scorerName } : {}),
    isLastSeason: seasonNumber >= 3,
    formation: formationText,
    tacticName: tacName,
    player: ourTopScorer?.p.name ?? momPlayerObj?.name ?? '에이스',
    playerOvr: ourTopScorer?.p.ovr ?? momPlayerObj?.ovr ?? 84,
    playerAge: ourTopScorer ? getPlayerAge(ourTopScorer.p) : 24,
    playerRating: (ourTopScorer?.st?.avgRating ?? 7.5).toFixed(2),
    goals: ourTopScorer?.st?.goals ?? 5,
    assists: ourTopScorer?.st?.assists ?? 3,
    cleanSheets: unsungHero?.st?.cleanSheets ?? 0,
    otherClub: closestRivalRow?.row.teamName ?? '라이벌 구단',
    otherRank: closestRivalRow?.rank ?? Math.max(1, userRank + 1),
    otherPlayer: rivalTopScorer?.p.name ?? '라이벌 에이스',
    otherGoals: rivalTopScorer?.st?.goals ?? 6,
    ovrBefore: 78,
    ovrGain: 8,
    remAdapt: 2,
    nextWinRound: nextWinRound ?? undefined,
    streak: exposure.consecutiveExactStreak,
    remainingRounds,
    usesCounter: activeTactic === 'counter',
    cupAlive,
    trebleAlive,
    hasTrophies,
    rivalGap: closestRivalRow ? Math.abs(closestRivalRow.row.points - userPoints) : undefined,
    rivalScorerKnown: Boolean(rivalTopScorer),
    playerPlayedLast: playedLastMatch(ourTopScorer?.p.id),
    playerIsGk: (ourTopScorer?.p ?? momPlayerObj)?.position === 'GK',
    momIsGk: ourHero?.isGk ?? momPlayerObj?.position === 'GK',
    momIsOurs: ourHero?.isOfficialMom ?? false,
    momPlayedFull: ourHero?.playedFull,
    oppPressing: oppTactic === 'gegenpressing',
    ...(lastUserMatch
      ? {
          ourGoals: uGoals,
          oppGoals: oGoals,
          result: uGoals > oGoals ? ('W' as const) : uGoals < oGoals ? ('L' as const) : ('D' as const),
          venue: isHome ? ('home' as const) : ('away' as const),
          goalDiff: uGoals - oGoals,
        }
      : {}),
  };

  // ── 0) FORMER USER STAR JOINING TRUE RIVAL CLUB (strictly filtered) ──
  // v11.5.0: only inside the event's own publication window (offseason → opening 2 rounds,
  // mid-season window → within 2 rounds), exactly once. Never resurfaces later in the season.
  const unseenBetrayal =
    competition !== 'league'
      ? undefined
      : rivalBetrayalEvents.find((ev) => {
          const betrayalKey = getRivalBetrayalNewsKey(ev);
          if (allSeenNewsTopicKeys.has(betrayalKey)) return false;
          if (publishedTransferNewsKeys.has(betrayalKey)) return false;
          if (!isTransferNewsTimely(ev, transferNewsNow)) return false;
          // Verify player is STILL actually at ev.toClubName (not re-transferred or re-signed)
          const actualClub = actualClubNameByPlayerId.get(ev.playerId);
          if (actualClub && actualClub !== ev.toClubName) return false;
          if (
            !isWorthyRivalBetrayal({
              playerOvr: ev.ovr,
              formerRecord: ev.formerRecord,
              transferKind: ev.transferKind,
            })
          ) {
            return false;
          }
          // Re-verify domestic club against strict rival rule so older saves with mid-table clubs never trigger
          const matchedDomesticClub = clubs.find((c) => c.name === ev.toClubName);
          if (
            matchedDomesticClub &&
            !isRivalClub({
              club: matchedDomesticClub,
              clubLeagueId: leagueId,
              userLeagueId: leagueId,
              userLeagueStandings: standings,
            })
          ) {
            return false;
          }
          return true;
        });
  if (unseenBetrayal) {
    const rec = unseenBetrayal.formerRecord;
    const topicKey = getRivalBetrayalNewsKey(unseenBetrayal);
    newlyPublishedTransferNewsKeys.push(topicKey);
    const [h1, h2, h3, h4, h5] = pickDistinctHandles(`${genKey}-betrayal`, 5);

    // Short record of his time with us, e.g. `유스 출신 · 12골 3도움`
    const legacyBits: string[] = [];
    if (rec.wasYouthGraduate) legacyBits.push('유스 출신');
    else if (rec.wasAwakenedByUser) legacyBits.push('직접 키운 선수');
    if (rec.goals >= 10) legacyBits.push(`${rec.goals}골 ${rec.assists}도움`);
    else if (rec.cleanSheets >= 8) legacyBits.push(`무실점 ${rec.cleanSheets}경기`);
    else if (rec.appearances >= 12) legacyBits.push(`${rec.appearances}경기 출전`);
    if (rec.wonTrophyWithUser) legacyBits.push('우승 멤버');
    const formerSummary = legacyBits.length > 0 ? legacyBits.slice(0, 2).join(' · ') : `${rec.goals}골 ${rec.assists}도움`;

    const moveLabel =
      unseenBetrayal.transferKind === 'fa_departure'
        ? 'FA 이적'
        : unseenBetrayal.transferKind === 'direct_sale'
          ? `이적료 €${unseenBetrayal.feeM}M`
          : unseenBetrayal.transferKind === 'trade'
            ? '트레이드'
            : `다른 팀을 거쳐 €${unseenBetrayal.feeM}M`;

    const bVariant = stableHash(`${genKey}-${unseenBetrayal.playerId}-bv`) % 5;
    const pName = unseenBetrayal.playerName;
    const destName = unseenBetrayal.toClubName;
    // A giant of another league also counts as a rival move, but we do not race it for the title or meet it weekly
    const abroad = !clubs.some((c) => c.name === destName);
    const headlinePool = [
      `${userClubName} 떠난 ${pName}, 행선지는 ${abroad ? '' : '라이벌 '}${destName}`,
      `${abroad ? '다른 리그 빅클럽' : '우승 경쟁팀'} 유니폼을 입었다… ${pName}, ${destName} 입단`,
      `${pName}, 하필 ${destName}… ${userClubName} 팬들 술렁`,
      `${userClubName}에서 뛰던 ${pName}, 이제 ${abroad ? `${destName} 선수다` : `${destName}에서 만난다`}`,
      `[오피셜] ${destName}, ${userClubName} 출신 ${pName} 영입`,
    ];
    const bodyPool = [
      abroad
        ? `${josa(pName, '이/가')} 다른 리그의 ${josa(destName, '으로/로')} 갔습니다(${moveLabel}). ${userClubName} 시절 이력은 ${formerSummary}. 팬들은 그가 남긴 경기 영상을 다시 찾아보고 있습니다.`
        : `${josa(pName, '이/가')} 우승을 다투는 ${josa(destName, '으로/로')} 갔습니다(${moveLabel}). ${userClubName} 시절 이력은 ${formerSummary}. 팬들은 다음 맞대결 날짜부터 찾고 있습니다.`,
      `${pName}(${formerSummary})의 새 팀은 ${destName}입니다(${moveLabel}). ${abroad ? `${userClubName} 팬들에게는 반갑지 않은 소식입니다.` : '두 팀의 다음 경기는 조용히 지나가지 않을 듯합니다.'}`,
      `${josa(destName, '이/가')} ${josa(pName, '을/를')} 데려갔습니다(${moveLabel}). ${userClubName}의 훈련과 세트피스를 속속들이 아는 선수입니다.`,
      `${josa(pName, '이/가')} 입단식에서 ${destName}의 엠블럼을 가리키며 웃었습니다(${moveLabel}). 그 사진은 ${userClubName} 팬들 사이에서도 하루 종일 돌았습니다.`,
      `${userClubName} 출신 ${josa(pName, '이/가')} ${destName} 선수가 됐습니다(${moveLabel}). 친정에 남긴 이력은 ${formerSummary}. ${abroad ? '이제 다른 리그 중계에서 볼 이름입니다.' : '다음에는 상대편 라커룸에서 나옵니다.'}`,
    ];
    const c1Pool = [
      `하필 ${josa(destName, '으로/로')} 가냐 ㅋㅋㅋㅋ ${abroad ? '챔스에서 만나면 보자' : '맞대결 때 보자'}`,
      `갈 팀이 그렇게 없었냐… 다른 데면 몰라도 ${josa(destName, '은/는')} 선 넘었지`,
      `이적할 수는 있는데 ${destName} 유니폼 입고 웃는 사진 보니까 속이 뒤집어지네`,
      `${pName} 가서도 응원하려고 했는데 행선지 보고 바로 마음 접었다`,
    ];
    const c2Pool = abroad
      ? [
          `리그가 달라서 매주 안 봐도 되는 게 그나마 위안이다`,
          `잘하면 배 아프고 못하면 마음 아플 듯`,
          `그 자리 누가 메우냐가 더 문제다. 보드진 대답 좀`,
          `저쪽 유니폼도 잘 어울리는 게 제일 짜증남`,
        ]
      : [
          `다음 맞대결 야유 예약 완료. 공도 못 잡게 딱 붙어라`,
          `우리 홈에 오는 날 귀마개 챙겨 와야 할 거다`,
          `우리 전술 다 알고 갔을 텐데 감독님이 그거 거꾸로 써먹었으면 좋겠다`,
          `친정팀 상대로 세리머니만 해봐라 진짜 가만 안 둔다`,
        ];
    const c4Pool = [
      `${destName} 팬인데 ${pName} 잘 쓰겠습니다~${abroad ? '' : ' 친정팀 상대로 결승골 넣으면 재밌겠다 ㅋ'}`,
      `${destName} 팬입니다 ㅋㅋ 좋은 선수 고맙습니다`,
      `우리 팀(${destName})에 딱 필요했던 자리인데 이걸 내주네 ㄷㄷ`,
      `${destName} 게시판 지금 축제임 ㅋㅋ${abroad ? ' 유니폼 벌써 주문했다' : ' 다음 맞대결 기대한다'}`,
    ];
    const c5Pool = [
      `ㄴ 우리가 우승해서 ${pName} 후회하게 만들면 됨`,
      abroad ? `ㄴ ㅋ 어차피 우리 팀이 이기면 그만임` : `ㄴ ㅋ 어차피 맞대결에서 이기면 그만임`,
      `ㄴ 데려가서 잘 써라~ 우리는 더 어린 애 키운다`,
      abroad ? `ㄴ 아직 글 볼 기분 아니다` : `ㄴ 우리랑 붙는 날 보자. 그때 실력으로 말해 줄게`,
    ];

    newItems.push({
      id: `${genKey}-rival-betrayal-${unseenBetrayal.playerId}`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: abroad ? '이적 속보' : '이적 속보 · 라이벌행',
      priority: 112,
      topicKey,
      headline: headlinePool[bVariant],
      body: bodyPool[bVariant],
      spoilerTag: `${abroad ? '빅클럽 이적' : '라이벌 이적'} · ${destName} 합류 (${moveLabel})`,
      visualMeta: {
        kind: 'rival_betrayal',
        leftLabel: userClubName,
        rightLabel: destName,
        leftColor: userClubPrimaryColor,
        rightColor: unseenBetrayal.toClubPrimaryColor ?? clubColorOf(destName),
        playerName: pName,
        playerSeed: unseenBetrayal.playerId,
        playerOvr: unseenBetrayal.ovr,
        playerPosition: unseenBetrayal.position,
        badgeText: abroad ? '빅클럽 이적' : '라이벌 이적',
      },
      comments: [
        {
          author: h1,
          text: c1Pool[bVariant % c1Pool.length],
          likes: 412 + (stableHash(`${genKey}-bl1`) % 280),
        },
        {
          author: h2,
          text: c2Pool[(bVariant + 1) % c2Pool.length],
          likes: 318 + (stableHash(`${genKey}-bl2`) % 210),
        },
        {
          author: h3,
          text: `ㄴ ${rec.wasAwakenedByUser ? '여기서 컸는데 저기서 웃고 있네 ㄹㅇ' : rec.wasYouthGraduate ? `유스부터 키운 애가 ${abroad ? '이렇게' : '라이벌로'} 가는 게 제일 아프다…` : '등번호 새긴 유니폼 서랍 깊숙이 넣었다 ㅠㅠ'}`,
          likes: 204 + (stableHash(`${genKey}-bl3`) % 150),
          isReply: true,
        },
        {
          author: h4,
          text: c4Pool[(bVariant + 2) % c4Pool.length],
          likes: 129 + (stableHash(`${genKey}-bl4`) % 110),
        },
        {
          author: h5,
          text: c5Pool[(bVariant + 3) % c5Pool.length],
          likes: 176 + (stableHash(`${genKey}-bl5`) % 120),
          isReply: true,
        },
      ],
    });

    const postTopic = `post-betrayal-${unseenBetrayal.id}`;
    if (!recentPostTopicKeys.has(postTopic)) {
      const betrayalCtx: CommunityTemplateContext = {
        ...baseCtx,
        player: unseenBetrayal.playerName,
        playerOvr: unseenBetrayal.ovr,
        otherClub: unseenBetrayal.toClubName,
        otherAbroad: abroad,
        formerSummary,
      };
      const tpl = pickUnusedTemplate(
        RIVAL_BETRAYAL_TEMPLATES,
        recentPostTemplateIds,
        `${genKey}-pbet`,
        betrayalCtx,
      );
      recentPostTemplateIds.add(tpl.id);
      newPosts.push(
        instantiateCommunityPost({
          template: tpl,
          ctx: betrayalCtx,
          id: `${genKey}-post-betrayal`,
          round,
          competition,
          topicKey: postTopic,
          seed: `${genKey}-post-betrayal`,
        }),
      );
    }
  }

  // ── A) REAL COMPLETED BIG TRANSFER (User recent trade OR World Mid-Season / Offseason Big Deal) ──
  const latestUserTrade = recentUserTrades[recentUserTrades.length - 1];
  const isFreshUserTrade =
    Boolean(latestUserTrade) &&
    competition === 'league' &&
    Math.abs(round - latestUserTrade.round) <= 2 &&
    Boolean(latestUserTrade.inPlayer);

  if (isFreshUserTrade && latestUserTrade) {
    const starIn = latestUserTrade.inPlayer;
    const fromClub = isClublessLabel(starIn.club) ? 'FA' : starIn.club;
    const topicKey = `user-trade-${starIn.id}`;
    if (!recentNewsTopicKeys.has(topicKey)) {
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-utrade`, 4);
      newItems.push({
        id: `${genKey}-big-user-transfer`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: '이적 전문 기자',
        priority: starIn.ovr >= 85 ? 100 : 90,
        topicKey,
        headline:
          fromClub === 'FA'
            ? `[오피셜] FA ${starIn.name}, ${userClubName} 합류`
            : `[오피셜] ${starIn.name}, ${fromClub} 떠나 ${userClubName} 합류`,
        body: `${josa(userClubName, '이/가')} ${fromClub === 'FA' ? '소속팀이 없던 ' : `${fromClub}에서 `}${josa(starIn.name, '을/를')} 데려왔습니다. 첫 선발이 언제일지가 다음 관심사입니다.`,
        spoilerTag: `${fromClub} ➔ ${userClubName} · OVR ${starIn.ovr}`,
        visualMeta: {
          kind: 'transfer_here_we_go',
          leftLabel: fromClub,
          rightLabel: userClubName,
          leftColor: clubColorOf(fromClub),
          rightColor: userClubPrimaryColor,
          playerName: starIn.name,
          playerSeed: starIn.id,
          playerOvr: starIn.ovr,
          playerPosition: starIn.position,
          badgeText: '이적 확정',
        },
        comments: [
          {
            author: h1,
            text: `아니 ${josa(starIn.name, '을/를')} 진짜 데려오네 ㅋㅋ 프런트 일 잘한다`,
            likes: 284 + (stableHash(`${genKey}-utl1`) % 190),
          },
          {
            author: h2,
            text: fromClub === 'FA' ? `이런 선수가 소속팀이 없었다는 게 더 신기하다` : `${fromClub} 팬들 지금 뒷목 잡고 있을 듯 ㅋㅋㅋㅋㅋ`,
            likes: 162 + (stableHash(`${genKey}-utl2`) % 130),
          },
          {
            author: h3,
            text: `ㄴ 처음 몇 경기는 봐주자. 적응할 시간은 줘야지`,
            likes: 98 + (stableHash(`${genKey}-utl3`) % 90),
            isReply: true,
          },
          {
            author: h4,
            text: fromClub === 'FA' ? `이적료 안 들고 온 것만 해도 이득이지` : `비싸게 줬다는 말도 있는데 우리한테 딱 필요한 자리였음`,
            likes: 81 + (stableHash(`${genKey}-utl4`) % 65),
          },
        ],
      });
    }

    const postTopic = `post-utrade-${starIn.id}`;
    if (!recentPostTopicKeys.has(postTopic)) {
      const dealCtx: CommunityTemplateContext = {
        ...baseCtx,
        player: starIn.name,
        playerOvr: starIn.ovr,
        otherClub: fromClub,
      };
      const tpl = pickUnusedTemplate(
        fromClub === 'FA' ? FREE_AGENT_SIGNING_TEMPLATES : TRANSFER_DEAL_TEMPLATES.slice(0, 2),
        recentPostTemplateIds,
        `${genKey}-put`,
        dealCtx,
      );
      recentPostTemplateIds.add(tpl.id);
      newPosts.push(
        instantiateCommunityPost({
          template: tpl,
          ctx: dealCtx,
          id: `${genKey}-post-utrade`,
          round,
          competition,
          topicKey: postTopic,
          seed: `${genKey}-post-utrade`,
        }),
      );
    }
  } else if (competition === 'league' && recentAiTransfers.length > 0) {
    const unseenBigMove = recentAiTransfers.find((t) => {
      if (t.ovr < 82) return false;
      const worldKey = getWorldTransferNewsKey(t);
      if (allSeenNewsTopicKeys.has(worldKey) || publishedTransferNewsKeys.has(worldKey)) {
        return false;
      }
      // Verify the player is STILL actually at t.toClubName (not moved again or signed by user)
      const actualClub = actualClubNameByPlayerId.get(t.playerId);
      if (actualClub && actualClub !== t.toClubName) return false;
      // our own big sale has an article of its own
      if (recentMarketNewsCues.some((c) => c.kind === 'big_cash_sale' && c.playerId === t.playerId)) return false;
      // v11.5.0: strict timing gate (offseason deal → opening 2 rounds, mid-season deal → within 2 rounds)
      return isTransferNewsTimely(t, transferNewsNow);
    });
    const shouldBroadcast = Boolean(unseenBigMove);

    if (shouldBroadcast && unseenBigMove) {
      const topicKey = getWorldTransferNewsKey(unseenBigMove);
      newlyPublishedTransferNewsKeys.push(topicKey);
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-wmove`, 4);
      const isFreeMove = unseenBigMove.feeM <= 0;
      // v12.91.0: a player without a club has no former side to leave, and no former fans to comment
      const wasClubless = isClublessLabel(unseenBigMove.fromClubName);
      const fromUs = unseenBigMove.fromClubName === userClubName;
      const moveFrom = wasClubless ? 'FA' : unseenBigMove.fromClubName;
      const moverLabel = `${unseenBigMove.playerName}(${unseenBigMove.age}세 · OVR ${unseenBigMove.ovr})`;
      const moverObj = josaOf(unseenBigMove.playerName, '을/를');
      newItems.push({
        id: `${genKey}-world-bigdeal`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: '이적 전문 기자',
        priority: unseenBigMove.ovr >= 85 ? 95 : 88,
        topicKey,
        headline: pick(
          wasClubless
            ? [
                `FA ${unseenBigMove.playerName}, ${josa(unseenBigMove.toClubName, '과/와')} 계약`,
                `[오피셜] FA ${unseenBigMove.playerName}, ${unseenBigMove.toClubName} 입단`,
                `소속팀 없던 ${unseenBigMove.playerName}, 새 팀은 ${unseenBigMove.toClubName}`,
              ]
            : [
                `[오피셜] ${unseenBigMove.playerName}, ${unseenBigMove.toClubName} 입단`,
                `${unseenBigMove.playerName}의 새 팀은 ${unseenBigMove.toClubName}`,
                `${unseenBigMove.fromClubName} 떠난 ${unseenBigMove.playerName}, ${unseenBigMove.toClubName} 유니폼 입었다`,
              ],
          `${genKey}-wmove-h`,
        ),
        body: wasClubless
          ? `${josa(unseenBigMove.toClubName, '이/가')} 소속팀이 없던 ${moverLabel}${moverObj} ${isFreeMove ? '이적료 없이' : `€${unseenBigMove.feeM}M을 들여`} 데려갔습니다. 새 팀 훈련에는 이미 합류했습니다.`
          : isFreeMove
            ? `${josa(unseenBigMove.toClubName, '이/가')} ${unseenBigMove.fromClubName}에서 뛰던 ${moverLabel}${moverObj} 이적료 없이 데려갔습니다. 새 팀 훈련에는 이미 합류했습니다.`
            : `${josa(unseenBigMove.toClubName, '이/가')} ${unseenBigMove.fromClubName}의 ${moverLabel}${moverObj} €${unseenBigMove.feeM}M에 데려갔습니다. 새 팀 훈련에는 이미 합류했습니다.`,
        spoilerTag: `${moveFrom} ➔ ${unseenBigMove.toClubName} · ${isFreeMove ? 'FA' : `€${unseenBigMove.feeM}M`}`,
        visualMeta: {
          kind: 'transfer_here_we_go',
          leftLabel: moveFrom,
          rightLabel: unseenBigMove.toClubName,
          leftColor: clubColorOf(moveFrom),
          rightColor: clubColorOf(unseenBigMove.toClubName),
          playerName: unseenBigMove.playerName,
          playerSeed: unseenBigMove.playerId,
          playerOvr: unseenBigMove.ovr,
          playerPosition: unseenBigMove.position,
          badgeText: `이적 확정 · ${isFreeMove ? 'FA' : `€${unseenBigMove.feeM}M`}`,
        },
        comments: [
          {
            author: h1,
            text: pick(
              [
                `${unseenBigMove.toClubName} 또 샀네 ㅋㅋㅋ 이번 시즌 작정했냐`,
                `${unseenBigMove.playerName} 결국 ${josa(unseenBigMove.toClubName, '으로/로')} 가는구나`,
                isFreeMove
                  ? `${unseenBigMove.toClubName} 이적료 한 푼 안 쓰고 데려가네`
                  : `${unseenBigMove.toClubName} 저 돈은 어디서 나오는 거임?`,
              ],
              `${genKey}-ail1-t`,
            ),
            likes: 214 + (stableHash(`${genKey}-ail1`) % 150),
          },
          {
            author: h2,
            text: pick(
              wasClubless
                ? [
                    `이런 선수가 소속팀 없이 있었다는 게 더 신기하다`,
                    `쉬는 동안 몸은 만들어 놨으려나`,
                    `계약금은 얼마나 받았을지 궁금하네`,
                  ]
                : fromUs
                  ? [
                      `잘 가라… 우리 유니폼 입고 뛴 건 안 잊는다`,
                      `입단 사진 보니까 이제야 실감 나네 ㅠㅠ`,
                      `그 자리 누구로 메우는지나 빨리 알려줘라`,
                    ]
                  : [
                      `${unseenBigMove.fromClubName} 팬들 오늘 잠 못 자겠다. 누구로 메우려고`,
                      `${unseenBigMove.fromClubName} 팬인데 묻지 마라… 나도 방금 알았다`,
                      `${unseenBigMove.fromClubName} 게시판 가봤는데 다들 욕할 힘도 없더라`,
                    ],
              `${genKey}-ail2-t`,
            ),
            likes: 146 + (stableHash(`${genKey}-ail2`) % 105),
          },
          {
            author: h3,
            text: fromUs ? `ㄴ 가서도 다치지만 마라` : `ㄴ 우리 팀으로 왔으면 했는데 아쉽다`,
            likes: 98 + (stableHash(`${genKey}-ail3`) % 75),
            isReply: true,
          },
          {
            author: h4,
            text: fromUs ? `저쪽 팬들은 지금 신났겠네` : `이적시장은 구경하는 게 제일 재밌다 ㅋㅋ`,
            likes: 76 + (stableHash(`${genKey}-ail4`) % 60),
          },
        ],
      });

      const postTopic = `post-worldtrade-${unseenBigMove.playerId}`;
      if (!recentPostTopicKeys.has(postTopic)) {
        const worldMoveCtx: CommunityTemplateContext = {
          ...baseCtx,
          fromClub: moveFrom,
          otherClub: unseenBigMove.toClubName,
          otherPlayer: unseenBigMove.playerName,
          playerOvr: unseenBigMove.ovr,
          feeM: unseenBigMove.feeM,
        };
        const tpl = pickUnusedTemplate(
          wasClubless
            ? WORLD_FREE_AGENT_TEMPLATES
            : fromUs
              ? OWN_STAR_LEFT_TEMPLATES
              : WORLD_BIG_TRANSFER_TEMPLATES,
          recentPostTemplateIds,
          `${genKey}-pwt`,
          worldMoveCtx,
        );
        recentPostTemplateIds.add(tpl.id);
        newPosts.push(
          instantiateCommunityPost({
            template: tpl,
            ctx: worldMoveCtx,
            id: `${genKey}-post-wmove`,
            round,
            competition,
            topicKey: postTopic,
            seed: `${genKey}-post-wmove`,
          }),
        );
      }
    }
  }

  // ── B0) LATE-SEASON EXPIRING CONTRACT SPOILER (Round 28+ / final 10 rounds) ──
  const lateSeasonContractWindow =
    competition === 'league' &&
    seasonNumber < 3 &&
    isContractNewsRound(round, totalRounds);
  if (lateSeasonContractWindow && round % 3 === 1) {
    // v12.91.0: only players on the settled list — the same list the offseason opens with
    const expiringSet = new Set(expiringContractIds ?? []);
    const targetExp = validSquad
      .filter((p) => expiringSet.has(p.id) && !isPlayerRetiringLocked(p))
      .sort((a, b) => b.ovr - a.ovr)
      .find((p) => !allSeenNewsTopicKeys.has(`fa-exp-${p.id}`));
    if (targetExp) {
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-faexp`, 4);
      newItems.push({
        id: `${genKey}-fa-contract-spoiler`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: '구단 전담 기자 · 라커룸 소식',
        priority: 91,
        topicKey: `fa-exp-${targetExp.id}`,
        headline: `${targetExp.name}, 시즌 끝나면 계약 만료… 재계약은 아직`,
        body: `시즌이 끝나 가는데 ${josa(targetExp.name, '과/와')}의 재계약은 도장을 찍지 못했습니다.${targetExp.awakening ? ' 직접 키운 선수라 재계약금은 30% 쌉니다.' : ''} 자금을 남겨 두지 않으면 FA로 떠날 수 있습니다.`,
        spoilerTag: '오프시즌 재계약 대상 · 자금 미리 준비',
        visualMeta: {
          kind: 'fa_contract_drama',
          leftLabel: userClubName,
          rightLabel: 'FA?',
          leftColor: userClubPrimaryColor,
          rightColor: NEUTRAL_CLUB_COLOR,
          playerName: targetExp.name,
          playerSeed: targetExp.id,
          playerOvr: targetExp.ovr,
          playerPosition: targetExp.position,
          badgeText: '계약 만료 임박',
        },
        comments: [
          {
            author: h1,
            text: `제발 돈 아껴놔라!! ${targetExp.name} 라이벌 가면 진짜 억장 무너진다 ㅠㅠ`,
            likes: 238 + (stableHash(`${genKey}-fal1`) % 150),
          },
          {
            author: h2,
            text: remainingRounds > 0 ? `순위 상금 많이 받아야 잡을 수 있겠네… 남은 경기 다 이기자` : `순위 상금 들어오면 이 사람부터 잡아라`,
            likes: 162 + (stableHash(`${genKey}-fal2`) % 110),
          },
          {
            author: h3,
            text: `ㄴ ${targetExp.awakening ? '우리가 키운 애라 재계약금 30% 싸게 된다니 그나마 다행 ㅋㅋ' : '한 번에 여러 명 만료되면 누굴 먼저 잡냐 진짜'}`,
            likes: 118 + (stableHash(`${genKey}-fal3`) % 85),
            isReply: true,
          },
          {
            author: h4,
            text: `벌써 다른 팀이 에이전트 만났다는 소문 돌던데 ㄷㄷ`,
            likes: 91 + (stableHash(`${genKey}-fal4`) % 70),
          },
        ],
      });

      const postTopic = `post-faexp-${targetExp.id}`;
      if (!recentPostTopicKeys.has(postTopic)) {
        const contractCtx: CommunityTemplateContext = {
          ...baseCtx,
          player: targetExp.name,
          playerOvr: targetExp.ovr,
        };
        const tpl = pickUnusedTemplate(
          FA_CONTRACT_DRAMA_TEMPLATES,
          recentPostTemplateIds,
          `${genKey}-pfa`,
          contractCtx,
        );
        recentPostTemplateIds.add(tpl.id);
        newPosts.push(
          instantiateCommunityPost({
            template: tpl,
            ctx: contractCtx,
            id: `${genKey}-post-faexp`,
            round,
            competition,
            topicKey: postTopic,
            seed: `${genKey}-post-faexp`,
          }),
        );
      }
    }
  }

  // ── B) TRANSFER WINDOW SPOILER (slumping club's ace) OR GOLDEN RACE / WONDERKID / LAST DANCE ──
  if (nearTransferWindow && slumpingAceClubs.length > 0) {
    const target = pick(slumpingAceClubs, `${genKey}-nfs`);
    const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-nfs`, 4);
    newItems.push({
      id: `${genKey}-transfer-nfs`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '이적 전문 기자 · 단독',
      priority: 93,
      topicKey: `nfs-${target.ace.id}`,
      headline: `[단독] ${target.clubName} ${target.rank}위 추락… 에이스 ${target.ace.name}도 흔들린다`,
      body: `${target.clubName}의 부진이 길어지자 ${target.ace.name}의 이름이 이적시장에서 들리기 시작했습니다. ${nextWinRound}R에 협상 문이 열릴 수 있습니다.`,
      spoilerTag: `${nextWinRound}R 이적시장 · ${target.ace.name} 협상 가능성`,
      visualMeta: {
        kind: 'transfer_war_hijack',
        leftLabel: target.clubName,
        rightLabel: `${userClubName}?`,
        leftColor: clubColorOf(target.clubName),
        rightColor: userClubPrimaryColor,
        playerName: target.ace.name,
        playerSeed: target.ace.id,
        playerOvr: target.ace.ovr,
        playerPosition: target.ace.position,
        badgeText: `${nextWinRound}R 협상 가능성`,
      },
      comments: [
        {
          author: h1,
          text: `${target.clubName} ${target.rank}위 실화냐 ㅋㅋㅋ ${target.ace.name} 나오고 싶겠다`,
          likes: 231 + (stableHash(`${genKey}-nfsl1`) % 160),
        },
        {
          author: h2,
          text: `${nextWinRound}R 열리면 물어라도 보자 ㄹㅇ`,
          likes: 158 + (stableHash(`${genKey}-nfsl2`) % 110),
        },
        {
          author: h3,
          text: `ㄴ 다른 빅클럽도 똑같은 생각 할걸 ㅋㅋ 돈 넉넉히 들고 가라`,
          likes: 112 + (stableHash(`${genKey}-nfsl3`) % 85),
          isReply: true,
        },
        {
          author: h4,
          text:
            seasonNumber < 3
              ? `이대로 강등권까지 가면 여름엔 바이아웃으로 풀릴 수도 있음 ㄷㄷ`
              : `잘하는 선수 하나로는 순위 못 지킨다는 거 또 배웠다`,
          likes: 88 + (stableHash(`${genKey}-nfsl4`) % 65),
        },
      ],
    });
  } else {
    // Rotate smoothly between: Golden Boot Race, Wonderkid Spotlight, Veteran Last Dance
    const aiYoungStars = Object.entries(aiRosters)
      .flatMap(([cid, roster]) => {
        const club = clubsById.get(cid);
        if (!club || club.isUser) return [];
        return roster
          .filter((p) => !p.isLegend && getPlayerAge(p) <= 21 && p.ovr >= 80)
          .map((p) => ({ clubName: club.name, clubColor: club.primaryColor, player: p, st: allPlayerStats[p.id] }));
      })
      .sort((a, b) => (b.st?.avgRating ?? 0) - (a.st?.avgRating ?? 0) || b.player.ovr - a.player.ovr);

    const retiringStars = Object.entries(aiRosters)
      .flatMap(([cid, roster]) => {
        const club = clubsById.get(cid);
        if (!club || club.isUser) return [];
        return roster
          .filter((p) => isPlayerRetiringLocked(p) && p.ovr >= 78)
          .map((p) => ({ clubName: club.name, clubColor: club.primaryColor, player: p }));
      });

    if (
      competition === 'league' &&
      round >= 10 &&
      ourTopScorer &&
      ourTopScorer.st!.goals >= 7 &&
      round % 3 === 0 &&
      !recentNewsTopicKeys.has(`gold-${ourTopScorer.p.id}`)
    ) {
      const [h1, h2] = pickDistinctHandles(`${genKey}-gold`, 2);
      newItems.push({
        id: `${genKey}-golden-race`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 득점왕 레이스`,
        priority: 79,
        topicKey: `gold-${ourTopScorer.p.id}`,
        headline: pick(
          [
            `[득점 레이스] ${ourTopScorer.p.name}, 시즌 ${ourTopScorer.st!.goals}골`,
            remainingRounds > 0
              ? `${ourTopScorer.p.name}, 벌써 시즌 ${ourTopScorer.st!.goals}골`
              : `${ourTopScorer.p.name}, ${ourTopScorer.st!.goals}골로 리그를 마쳤다`,
            `${userClubName} 팀 내 득점 1위 ${ourTopScorer.p.name}… 어느새 ${ourTopScorer.st!.goals}골`,
          ],
          `${genKey}-gold-h`,
        ),
        body: `${ourTopScorer.p.name}의 이번 시즌 기록은 ${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움, 평균 평점 ${ourTopScorer.st!.avgRating.toFixed(2)}. ${userClubName}에서 가장 많이 넣은 선수입니다.`,
        spoilerTag: `${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움 · 평점 ${ourTopScorer.st!.avgRating.toFixed(2)}`,
        visualMeta: {
          kind: 'awards_gala',
          leftLabel: userClubName,
          leftColor: userClubPrimaryColor,
          playerName: ourTopScorer.p.name,
          playerSeed: ourTopScorer.p.id,
          playerOvr: ourTopScorer.p.ovr,
          playerPosition: ourTopScorer.p.position,
          statChip: `${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움`,
          badgeText: `시즌 ${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움`,
        },
        comments: [
          {
            author: h1,
            text: pick(
              [
                `${ourTopScorer.p.name} 공만 잡으면 일어나게 된다 ㅋㅋ`,
                `${ourTopScorer.st!.goals}골이면 내 출근 횟수보다 많은 거 아니냐 ㅋㅋ`,
                `${ourTopScorer.p.name} 골 영상만 모아서 보는데 한 시간 순삭`,
              ],
              `${genKey}-gl1-t`,
            ),
            likes: 182 + (stableHash(`${genKey}-gl1`) % 130),
          },
          {
            author: h2,
            text:
              remainingRounds > 0
                ? `득점왕까지 몇 골 남았는지 세고 있는 사람 나만 있냐`
                : `시즌 첫 골부터 다시 돌려보는 중이다`,
            likes: 114 + (stableHash(`${genKey}-gl2`) % 90),
          },
        ],
      });
    } else if (competition === 'league' && round >= 16 && retiringStars.length > 0 && round % 4 === 0) {
      const vet = pick(retiringStars, `${genKey}-ret`);
      const topicKey = `retire-${vet.player.id}`;
      if (!recentNewsTopicKeys.has(topicKey)) {
        const [h1, h2] = pickDistinctHandles(`${genKey}-ret`, 2);
        newItems.push({
          id: `${genKey}-retire`,
          round,
          competition,
          category: 'media',
          sourceLabel: outlet,
          priority: 64,
          topicKey,
          headline: `${vet.clubName} ${vet.player.name}(${getPlayerAge(vet.player)}세), 이번 시즌 끝으로 은퇴`,
          body: `${josa(vet.player.name, '이/가')} 시즌이 끝나면 축구화를 벗겠다고 밝혔습니다. 은퇴를 앞둔 선수라 이적시장에는 나오지 않습니다.`,
          spoilerTag: '은퇴 예정 · 이적 불가',
          visualMeta: {
            kind: 'veteran_farewell',
            leftLabel: vet.clubName,
            leftColor: vet.clubColor || '#ef4444',
            playerName: vet.player.name,
            playerSeed: vet.player.id,
            playerOvr: vet.player.ovr,
            playerAge: getPlayerAge(vet.player),
            playerPosition: vet.player.position,
            badgeText: `${getPlayerAge(vet.player)}세 · 은퇴 예고`,
          },
          comments: [
            {
              author: h1,
              text: `${vet.player.name}도 이제 가는구나… 나도 나이 먹었다는 뜻이네 ㅠㅠ`,
              likes: 165 + (stableHash(`${genKey}-retl1`) % 110),
            },
            {
              author: h2,
              text: `은퇴 시즌이라 이적도 안 한대. 끝까지 다치지 말고 잘 뛰길`,
              likes: 82 + (stableHash(`${genKey}-retl2`) % 75),
            },
          ],
        });
      }
    } else if (aiYoungStars.length > 0) {
      const star = pick(aiYoungStars.slice(0, 8), `${genKey}-aiyouth`);
      const topicKey = `youth-${star.player.id}`;
      if (!recentNewsTopicKeys.has(topicKey)) {
        const [h1, h2] = pickDistinctHandles(`${genKey}-aiyouth`, 2);
        newItems.push({
          id: `${genKey}-aiyouth`,
          round,
          competition,
          category: 'media',
          sourceLabel: outlet,
          priority: 60,
          topicKey,
          headline: pick(
            [
              `${star.clubName} ${getPlayerAge(star.player)}세 ${star.player.name}, 스카우트들이 모인다`,
              `${star.clubName}의 ${getPlayerAge(star.player)}살, ${star.player.name}에게 눈길이 쏠린다`,
              `요즘 관중석에 스카우트가 부쩍 늘었다, 이유는 ${star.player.name}`,
            ],
            `${genKey}-aiyouth-h`,
          ),
          body: `${star.clubName}의 ${star.player.name}(OVR ${star.player.ovr}). 요즘 빅클럽 스카우트들의 수첩에 자주 적히는 이름입니다.`,
          spoilerTag: `${star.clubName} · ${getPlayerAge(star.player)}세 유망주`,
          visualMeta: {
            kind: getPlayerAge(star.player) <= 20 ? 'youth_debut_tunnel' : 'wonderkid_rising',
            leftLabel: star.clubName,
            leftColor: star.clubColor || '#38bdf8',
            playerName: star.player.name,
            playerSeed: star.player.id,
            playerOvr: star.player.ovr,
            playerAge: getPlayerAge(star.player),
            playerPosition: star.player.position,
            statChip: `OVR ${star.player.ovr}`,
            badgeText: `${getPlayerAge(star.player)}세 유망주`,
          },
          comments: [
            {
              author: h1,
              text: `${getPlayerAge(star.player)}살에 OVR ${star.player.ovr} 실화냐 ㅋㅋ 난 그 나이에 뭐 했지`,
              likes: 148 + (stableHash(`${genKey}-yl1`) % 120),
            },
            {
              author: h2,
              text: `몸값 더 오르기 전에 우리가 데려왔으면 좋겠다 진심`,
              likes: 94 + (stableHash(`${genKey}-yl2`) % 75),
            },
          ],
        });
      }
    }
  }

  // ── C) TRAINING GROUND / PREMONITION / MEGA AWAKENING ──
  const premonitionPlayers = validSquad.filter((p) => Boolean(awakeningPremonitions[p.id]) && !p.awakening);
  const nearPremonitionPlayers = validSquad.filter(
    (p) =>
      focusedDevelopmentPlayerIds.includes(p.id) &&
      !p.awakening &&
      !awakeningPremonitions[p.id] &&
      (awakeningProgressByPlayerId[p.id] ?? 0) >= 68,
  );
  const megaAwakened = validSquad.find(
    (p) =>
      p.awakening &&
      p.awakening.ovrGain >= 7 &&
      isAwakeningRecordFromSeason(p.awakening, seasonNumber),
  );

  if (megaAwakened && !recentNewsTopicKeys.has(`mega-${megaAwakened.id}`)) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-mega`, 3);
    const awkAfterOvr =
      megaAwakened.awakening!.originalOvr + megaAwakened.awakening!.ovrGain;
    newItems.push({
      id: `${genKey}-train-mega`,
      round,
      competition,
      category: 'training',
      sourceLabel: `${outlet} · 육성 특집`,
      priority: 96,
      topicKey: `mega-${megaAwakened.id}`,
      headline: `${megaAwakened.name}, OVR +${megaAwakened.awakening!.ovrGain} 대각성`,
      body: `OVR ${megaAwakened.awakening!.originalOvr}에서 ${awkAfterOvr}까지. ${josa(megaAwakened.name, '이/가')} 시즌 도중 다른 선수가 됐습니다. 계속 기용한 ${userClubName} 벤치의 선택이 통했습니다.`,
      spoilerTag: `대각성 +${megaAwakened.awakening!.ovrGain}${seasonNumber < 3 ? ' · 재계약금 30% 할인' : ''}`,
      visualMeta: {
        kind: 'training_awakening',
        leftColor: userClubPrimaryColor,
        playerName: megaAwakened.name,
        playerSeed: megaAwakened.id,
        ovrBefore: megaAwakened.awakening!.originalOvr,
        playerOvr: awkAfterOvr,
        playerPosition: megaAwakened.position,
        badgeText: `대각성 +${megaAwakened.awakening!.ovrGain}`,
      },
      comments: [
        {
          author: h1,
          text: `아니 OVR ${megaAwakened.awakening!.originalOvr}짜리를 ${josa(awkAfterOvr, '으로/로')} 만들어놓네 ㅋㅋㅋ 감독이 아니라 연금술사냐`,
          likes: 342 + (stableHash(`${genKey}-mgl1`) % 220),
        },
        {
          author: h2,
          text: `우리 팀이었으면 벤치에만 앉혀 두다 팔았을 텐데 부럽다 진심;;`,
          likes: 204 + (stableHash(`${genKey}-mgl2`) % 140),
        },
        {
          author: h3,
          text:
            seasonNumber < 3
              ? `ㄴ 직접 키운 선수라 재계약도 30% 싸게 된다며? ㅋㅋㅋㅋ`
              : `ㄴ 이걸 매주 직접 보는 사람들이 승자다 ㅋㅋㅋㅋ`,
          likes: 151 + (stableHash(`${genKey}-mgl3`) % 110),
          isReply: true,
        },
      ],
    });
  } else if (premonitionPlayers.length > 0 && !recentNewsTopicKeys.has(`prem-${premonitionPlayers[0].id}`)) {
    const p = premonitionPlayers[0];
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-prem`, 3);
    newItems.push({
      id: `${genKey}-train-prem`,
      round,
      competition,
      category: 'training',
      sourceLabel: '훈련장 리포트',
      priority: 86,
      topicKey: `prem-${p.id}`,
      headline: `⚡ ${p.name}, 요즘 훈련장에서 심상치 않다`,
      body: `요즘 ${p.name}(OVR ${p.ovr})의 훈련을 본 코치들은 같은 말을 합니다. 큰 경기에서 한 번 터지면 달라질 선수라는 겁니다.`,
      spoilerTag: '⚡잠재력 꿈틀 · 선발 기용, 시너지 4선 이상 유지',
      visualMeta: {
        kind: 'training_awakening',
        leftColor: userClubPrimaryColor,
        playerName: p.name,
        playerSeed: p.id,
        playerOvr: p.ovr,
        playerPosition: p.position,
        badgeText: '⚡ 잠재력 꿈틀 · 각성 임박',
      },
      comments: [
        {
          author: h1,
          text: `${p.name} 훈련 영상 봤는데 움직임이 다르더라 ㅋㅋ 조만간 한 건 한다`,
          likes: 164 + (stableHash(`${genKey}-prl1`) % 120),
        },
        {
          author: h2,
          text:
            remainingRounds > 0
              ? `시너지 깨지 말고 계속 선발로 써라!! 지금이 타이밍임`
              : `시즌 다 끝나 가는데 이제 와서 몸이 올라오네 ㅋㅋ`,
          likes: 112 + (stableHash(`${genKey}-prl2`) % 85),
        },
        {
          author: h3,
          // v12.81.0: from 30 (new age) the step-up is a roll — 30~31 at least hold, 32+ a late bloom or a hold
          text:
            seasonNumber >= 3
              ? remainingRounds > 0
                ? `ㄴ 이번 시즌 안에 터지는 거 꼭 보고 싶다`
                : `ㄴ 조금만 일찍 올라왔으면 얼마나 좋아`
              : getPlayerAge(p) + 1 >= 32
                ? `ㄴ 베테랑이라 장담은 못 하는데 오프시즌에 늦게 필 수도 있음`
                : getPlayerAge(p) + 1 >= 30
                  ? `ㄴ 시즌 안에 안 터져도 오프시즌에 최소 유지는 한대. 잘하면 +2`
                  : `ㄴ 시즌 안에 안 터져도 오프시즌에 2~3은 오른대. 손해 볼 게 없음 ㅋㅋ`,
          likes: 88 + (stableHash(`${genKey}-prl3`) % 65),
          isReply: true,
        },
      ],
    });
  } else if (nearPremonitionPlayers.length > 0) {
    const p = nearPremonitionPlayers[0];
    const pct = Math.min(99, Math.round(awakeningProgressByPlayerId[p.id] ?? 75));
    newItems.push({
      id: `${genKey}-train-near`,
      round,
      competition,
      category: 'training',
      sourceLabel: '훈련장 리포트',
      priority: 70,
      topicKey: `near-${p.id}`,
      headline: `[훈련장] ${p.name}, 집중 육성 숙련도 ${pct}%`,
      body: `${userClubName} 훈련장에서 ${p.name}의 움직임이 부쩍 날카로워졌습니다. 주포지션으로 뛰고 시너지 4선 이상을 지키면 잠재력이 깨어날 수 있습니다.`,
      spoilerTag: `육성 ${pct}% · ⚡꿈틀 임박`,
      visualMeta: {
        kind: 'training_awakening',
        leftColor: userClubPrimaryColor,
        playerName: p.name,
        playerSeed: p.id,
        playerOvr: p.ovr,
        playerPosition: p.position,
        badgeText: `훈련 숙련도 ${pct}% · ⚡꿈틀 임박`,
      },
    });
  }

  // ── D) TACTICAL EXPOSURE & OUR LATEST MATCH HERO REPORT ──
  // v12.66: one column per warning level, then quiet for three rounds unless it escalates —
  // it used to run every round the same shape stayed on and filled a fifth of the feed
  const tacticsExpTopicKey = `tactics-exp-${exposure.tier}-${formation}-${activeTactic}`;
  if (
    (exposure.tier === 'danger' || exposure.tier === 'warning') &&
    remainingRounds > 0 &&
    !recentNewsTopicKeys.has(tacticsExpTopicKey)
  ) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tac`, 3);
    const streakN = exposure.consecutiveExactStreak;
    const streakText = streakN >= 2 ? `${streakN}경기째` : '요즘 계속';
    const dangerHeadlines = [
      `"이제 다 읽힌다"… 상대 감독들, ${userClubName}의 ${formationText}·${tacName} 대비 끝냈다`,
      `${streakText} 같은 ${formationText}… 상대 분석팀은 ${userClubName} 영상만 돌려 본다`,
      `"어디로 올지 다 안다" ${userClubName}의 ${tacName}, 상대가 먼저 움직인다`,
    ];
    const warningHeadlines = [
      `리그 분석관들, ${userClubName}의 ${formationText} 들여다보기 시작했다`,
      `${userClubName}의 ${formationText}, 슬슬 상대 분석 노트에 오른다`,
      `${streakText} 같은 판… ${userClubName} ${tacName}의 약점을 찾는 눈이 늘었다`,
    ];
    const bodies = [
      `${userClubName}의 전술이 ${streakText} 그대로입니다. 강팀 감독이라면 하프타임 전에 맞춤 대응을 꺼낼 수 있습니다.`,
      `포메이션과 전술이 ${streakText} 같습니다. 상대 벤치는 이미 대응 그림을 그려 뒀고, 큰 경기일수록 그 준비가 먼저 드러납니다.`,
      `한 전력분석관은 "${formationText} 배치와 ${tacName} 운영이 매번 같다"며 상대가 준비한 압박과 역습을 조심하라고 짚었습니다.`,
    ];
    newItems.push({
      id: `${genKey}-tactics-exp`,
      round,
      competition,
      category: 'tactics',
      sourceLabel: '전술 분석칼럼',
      priority: exposure.tier === 'danger' ? 91 : 73,
      topicKey: tacticsExpTopicKey,
      headline: pick(exposure.tier === 'danger' ? dangerHeadlines : warningHeadlines, `${genKey}-tac-h`),
      body: pick(bodies, `${genKey}-tac-b`),
      spoilerTag: `전술 노출 ${Math.round(exposure.exposureScore)} · 포메이션이나 전술을 바꿀 때`,
      visualMeta: {
        kind: 'tactical_pressure',
        leftColor: userClubPrimaryColor,
        playerName: momPlayerObj?.name ?? userClubName,
        playerSeed: momPlayerObj?.id ?? 'tac-player',
        playerOvr: momPlayerObj?.ovr,
        badgeText: `${formatFormationShort(formation)} · ${tacShort} 노출 ${Math.round(exposure.exposureScore)}`,
      },
      comments: [
        {
          author: h1,
          text: `아니 ${streakText} 똑같이 나오는데 상대가 모를 수가 있냐고 ㅋㅋㅋ`,
          likes: 184 + (stableHash(`${genKey}-tl1`) % 130),
        },
        {
          author: h2,
          text: `다음 빅매치에서 당하고 후회하지 말고 제발 한 번만 바꿔보자`,
          likes: 118 + (stableHash(`${genKey}-tl2`) % 95),
        },
        {
          author: h3,
          text: `ㄴ 몇 경기만 다르게 나가도 덜 읽힐 텐데 감독 고집이 너무 셈 ㄹㅇ`,
          likes: 76 + (stableHash(`${genKey}-tl3`) % 60),
          isReply: true,
        },
      ],
    });
  }

  // ── D2) v11.4.2 DEDICATED UCL COVERAGE (Final Preview / Final Result / Knockouts / Big-Club Nights) ──
  const isUclComp = competition === 'ucl';
  let handledByUclSpecial = false;
  let uclMatchAlreadyTold = false;
  if (isUclComp && ucl) {
    const heroMeta = (hero: MatchHero) => {
      const p = validSquad.find((x) => x.id === hero.id) ?? validSquad.find((x) => x.name === hero.name);
      return {
        playerName: hero.name,
        playerSeed: p?.id ?? hero.id,
        playerOvr: p?.ovr,
        playerPosition: p?.position,
      };
    };
    const uclClubStrength = (cid: string): number => {
      const c = clubsById.get(cid);
      return c ? (c.att + c.mid + c.def) / 3 : 80;
    };

    const finalTie = ucl.ties?.final?.[0];
    const userInFinal =
      finalTie &&
      (finalTie.teamAId === USER_CLUB_ID || finalTie.teamBId === USER_CLUB_ID);

    // (1) UCL FINAL RESULT (Completed!)
    if (userInFinal && finalTie.leg1 && !allSeenNewsTopicKeys.has(`ucl-final-res-s${seasonNumber}`)) {
      const finOppId =
        finalTie.teamAId === USER_CLUB_ID ? finalTie.teamBId : finalTie.teamAId;
      const finOppName = clubsById.get(finOppId)?.name ?? '결승 상대';
      const finOppColor = clubsById.get(finOppId)?.primaryColor ?? '#64748b';
      const wonFinal = finalTie.winnerId === USER_CLUB_ID;
      const res = finalTie.leg1;
      const isUserHomeFin = res.homeTeamId === USER_CLUB_ID;
      const gf = isUserHomeFin ? res.homeGoals : res.awayGoals;
      const ga = isUserHomeFin ? res.awayGoals : res.homeGoals;
      const pen = res.extraTime?.penalties;
      const penStr = pen
        ? isUserHomeFin
          ? ` (PK ${pen.homePenGoals}-${pen.awayPenGoals})`
          : ` (PK ${pen.awayPenGoals}-${pen.homePenGoals})`
        : '';
      const finScore = `${gf} - ${ga}${penStr}`;
      const finHero = ourMatchHero(res);
      const finHeroText = `${finHero.name}(${finHero.rating.toFixed(1)})`;
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-uclfinres`, 4);
      newItems.push({
        id: `${genKey}-ucl-final-result`,
        round,
        competition: 'ucl',
        category: 'media',
        sourceLabel: 'UEFA 챔피언스리그 결승',
        priority: wonFinal ? 118 : 110,
        topicKey: `ucl-final-res-s${seasonNumber}`,
        headline: wonFinal
          ? `${userClubName}, 유럽 정상에 섰다! 결승에서 ${finOppName} ${finScore}`
          : `${userClubName}, UCL 결승서 ${finOppName}에 ${finScore}… 빅이어 앞에서 멈췄다`,
        body: wonFinal
          ? `${josa(userClubName, '이/가')} 챔피언스리그 결승에서 ${josa(finOppName, '을/를')} ${josa(finScore, '으로/로')} 꺾고 빅이어를 들었습니다. 팀에서 가장 높은 평점은 ${finHeroText}입니다. 주장은 트로피를 내려놓을 생각이 없어 보였습니다.`
          : `${josa(userClubName, '이/가')} 챔피언스리그 결승에서 ${finOppName}에 ${josa(finScore, '으로/로')} 졌습니다. 은메달을 목에 건 선수들은 한동안 그라운드를 떠나지 못했습니다.`,
        spoilerTag: wonFinal
          ? `UCL 우승 · 결승 ${finScore}`
          : `UCL 결승 준우승 · ${finScore}`,
        visualMeta: {
          kind: wonFinal ? 'title_parade' : 'crisis_press',
          leftLabel: userClubName,
          rightLabel: finOppName,
          leftColor: userClubPrimaryColor,
          rightColor: finOppColor,
          scoreText: `${gf} - ${ga}`,
          ...heroMeta(finHero),
          badgeText: wonFinal ? 'UCL 우승' : 'UCL 준우승',
          isWin: wonFinal,
          isLoss: !wonFinal,
        },
        comments: wonFinal
          ? [
              { author: h1, text: `우리가 진짜 빅이어를 들었다고?!?! ㅠㅠㅠㅠ 새벽에 눈물 터졌다`, likes: 612 + (stableHash(`${genKey}-ufr1`) % 350) },
              { author: h2, text: `결승 ${finOppName}전 ${finScore}. ${finHero.name} 동상 세워라 당장!!`, likes: 428 + (stableHash(`${genKey}-ufr2`) % 240) },
              { author: h3, text: `ㄴ 타팀 팬인데 오늘은 인정한다. 축하한다`, likes: 254 + (stableHash(`${genKey}-ufr3`) % 160), isReply: true },
              { author: h4, text: `살다 보니 챔스 우승팀 팬이 되는 날이 오네 ㅠㅠ`, likes: 186 + (stableHash(`${genKey}-ufr4`) % 120) },
            ]
          : [
              { author: h1, text: `결승까지 진짜 고생 많았다… 한 경기가 이렇게 멀구나 ㅠㅠ`, likes: 382 + (stableHash(`${genKey}-ufr1`) % 220) },
              { author: h2, text: `${finOppName} 상대로 여기까지 온 것도 대단함. 다들 고개 들어라`, likes: 244 + (stableHash(`${genKey}-ufr2`) % 150) },
              { author: h3, text: `ㄴ 머리로는 아는데 시상식은 못 보겠더라`, likes: 162 + (stableHash(`${genKey}-ufr3`) % 110), isReply: true },
              { author: h4, text: `UCL 결승에서 우리 팀 노래 부른 것만으로 평생 얘깃거리다`, likes: 118 + (stableHash(`${genKey}-ufr4`) % 80) },
            ],
      });
      newPosts.push({
        id: `${genKey}-post-ucl-final-res`,
        round,
        competition: 'ucl',
        boardTag: wonFinal ? '개념글' : '속보',
        title: wonFinal
          ? `${userClubName} 챔스 우승!!!! ${finOppName} ${finScore}`
          : `[결승 후기] ${finOppName}전 ${finScore}… 빅이어 바로 앞이었는데 ㅠㅠ`,
        author: h1,
        body: wonFinal
          ? `챔스 결승 ${finOppName}전 ${finScore} 승리!! ${finHeroText} 미쳤고 빅이어는 우리 거다 ㅋㅋ 오늘 잠은 다 잤다`
          : `챔스 결승 ${finOppName}전 ${finScore} 패배… 분하지만 여기까지 온 선수들한테 박수 보낸다.`,
        views: wonFinal ? 18420 + (stableHash(`${genKey}-ufv`) % 6500) : 12800 + (stableHash(`${genKey}-ufv`) % 4200),
        upvotes: wonFinal ? 980 + (stableHash(`${genKey}-ufu`) % 450) : 520 + (stableHash(`${genKey}-ufu`) % 260),
        downvotes: 18 + (stableHash(`${genKey}-ufd`) % 35),
        comments: [
          { author: h2, text: wonFinal ? `나 지금 회사인데 화장실에서 울고 있음` : `아 진짜 찬스 하나만 들어갔어도 ㅠㅠ`, likes: 312 },
          { author: h3, text: wonFinal ? `ㄴ 오늘은 울어도 된다 ㅋㅋㅋ` : `ㄴ 수고했다 선수들아 고개 숙이지 마라`, likes: 214, isReply: true },
        ],
        topicKey: `post-ucl-final-res-s${seasonNumber}`,
      });
      handledByUclSpecial = true;
    }
    // (2) UCL FINAL PREVIEW (Upcoming!)
    else if (userInFinal && !finalTie.leg1 && !allSeenNewsTopicKeys.has(`ucl-final-prev-s${seasonNumber}`)) {
      const finOppId =
        finalTie.teamAId === USER_CLUB_ID ? finalTie.teamBId : finalTie.teamAId;
      const finOppName = clubsById.get(finOppId)?.name ?? '결승 상대';
      const finOppColor = clubsById.get(finOppId)?.primaryColor ?? '#38bdf8';
      const finOppStr = uclClubStrength(finOppId);
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-uclfinprev`, 4);
      newItems.push({
        id: `${genKey}-ucl-final-preview`,
        round,
        competition: 'ucl',
        category: 'tactics',
        sourceLabel: 'UEFA 챔피언스리그 결승 프리뷰',
        priority: 114,
        topicKey: `ucl-final-prev-s${seasonNumber}`,
        headline: `[UCL 결승] ${userClubName} vs ${finOppName}, 빅이어까지 한 경기`,
        body: `챔피언스리그 결승 상대는 ${finOppStr >= 84 ? `전력 ${finOppStr.toFixed(1)}의 강호 ` : ''}${finOppName}입니다. 이기면 빅이어, 지면 준우승. ${userClubName}의 선발 명단에 시선이 모입니다.`,
        spoilerTag: `UCL 결승 · 상대 ${finOppName}`,
        visualMeta: {
          kind: 'ucl_knockout_night',
          leftLabel: userClubName,
          rightLabel: finOppName,
          leftColor: userClubPrimaryColor,
          rightColor: finOppColor,
          scoreText: '결승',
          playerName: ourTopScorer?.p.name ?? momPlayerObj?.name ?? userClubName,
          playerSeed: ourTopScorer?.p.id ?? momPlayerObj?.id ?? 'ucl-final',
          playerOvr: ourTopScorer?.p.ovr ?? momPlayerObj?.ovr,
          playerPosition: ourTopScorer?.p.position ?? momPlayerObj?.position,
          badgeText: 'UCL 결승',
        },
        comments: [
          { author: h1, text: `드디어 챔스 결승이다 ㄷㄷㄷ ${finOppName} 꺾고 빅이어 들자!!`, likes: 486 + (stableHash(`${genKey}-ufp1`) % 260) },
          { author: h2, text: `단판이니까 체력이랑 사기 채우고, 우리 전술 읽혔는지도 보고 들어가자`, likes: 312 + (stableHash(`${genKey}-ufp2`) % 180) },
          { author: h3, text: `ㄴ ${finOppName} 공격 장난 아니던데 수비가 버텨줘야 됨`, likes: 194 + (stableHash(`${genKey}-ufp3`) % 120), isReply: true },
          { author: h4, text: `유니폼 빨아놨고 휴가 냈다. 이제 이기기만 하면 됨`, likes: 152 + (stableHash(`${genKey}-ufp4`) % 95) },
        ],
      });
      newPosts.push({
        id: `${genKey}-post-ucl-final-prev`,
        round,
        competition: 'ucl',
        boardTag: '실시간',
        title: `${userClubName} vs ${finOppName} 챔스 결승 예상 스코어 적고 가라`,
        author: h1,
        body: `상대는 ${finOppName}(전력 ${finOppStr.toFixed(1)}). 한 방에 갈릴 텐데 다들 스코어랑 누가 넣을지 적어봐라. 맞힌 사람은 평생 자랑해도 됨`,
        views: 14650 + (stableHash(`${genKey}-ufpv`) % 4800),
        upvotes: 640 + (stableHash(`${genKey}-ufpu`) % 310),
        downvotes: 14 + (stableHash(`${genKey}-ufpd`) % 25),
        comments: [
          { author: h2, text: `${ourTopScorer?.p.name ?? '우리 에이스'} 결승골, 2-1 우승 간다 ㄹㅇ`, likes: 248 },
          { author: h3, text: `ㄴ 연장 가면 내 심장이 먼저 멈춘다. 90분에 끝내자`, likes: 164, isReply: true },
        ],
        topicKey: `post-ucl-final-prev-s${seasonNumber}`,
      });
      handledByUclSpecial = true;
    }
    // (3) UCL KNOCKOUT TIE (PO / R16 / QF / SF)
    else if (ucl.stage !== 'league_phase' && ucl.stage !== 'special_transfer') {
      const koOrder: Array<'sf' | 'qf' | 'r16' | 'playoff'> = ['sf', 'qf', 'r16', 'playoff'];
      let latestUserTie: { stageKey: 'sf' | 'qf' | 'r16' | 'playoff'; tie: UclKnockoutTie } | null = null;
      for (const sk of koOrder) {
        const found = (ucl.ties?.[sk] ?? []).find(
          (t) =>
            (t.teamAId === USER_CLUB_ID || t.teamBId === USER_CLUB_ID) &&
            (Boolean(t.leg2) || Boolean(t.leg1)),
        );
        if (found) {
          latestUserTie = { stageKey: sk, tie: found };
          break;
        }
      }
      // v12.91.0: once we are out the other ties play on; our last leg is not news a second time
      const koTopicKey = latestUserTie
        ? `ucl-ko-${latestUserTie.stageKey}-${latestUserTie.tie.leg2 ? 'l2' : 'l1'}-s${seasonNumber}`
        : '';
      if (latestUserTie && allSeenNewsTopicKeys.has(koTopicKey)) {
        handledByUclSpecial = true;
        uclMatchAlreadyTold = true;
      } else if (latestUserTie) {
        const { stageKey, tie } = latestUserTie;
        const stageKo = UCL_STAGE_NEWS_LABEL[stageKey];
        const isLeg2 = Boolean(tie.leg2);
        const legRes = (isLeg2 ? tie.leg2 : tie.leg1)!;
        const tieOppId = tie.teamAId === USER_CLUB_ID ? tie.teamBId : tie.teamAId;
        const tieOppName = clubsById.get(tieOppId)?.name ?? oppName;
        const tieOppColor = clubsById.get(tieOppId)?.primaryColor ?? '#38bdf8';
        const tieOppStr = uclClubStrength(tieOppId);
        const isBigGiant = tieOppStr >= 83.5;
        const isUserHomeLeg = legRes.homeTeamId === USER_CLUB_ID;
        const lgf = isUserHomeLeg ? legRes.homeGoals : legRes.awayGoals;
        const lga = isUserHomeLeg ? legRes.awayGoals : legRes.homeGoals;
        const legScore = `${lgf} - ${lga}`;
        const userAgg = tie.teamAId === USER_CLUB_ID ? tie.aggTeamA : tie.aggTeamB;
        const oppAgg = tie.teamAId === USER_CLUB_ID ? tie.aggTeamB : tie.aggTeamA;
        const aggText = `합산 ${userAgg}-${oppAgg}`;
        const aggTied = userAgg === oppAgg;
        const legHero = ourMatchHero(legRes);
        const legHeroText = `${legHero.name}(${legHero.rating.toFixed(1)})`;
        const nextStageKo = { playoff: '16강', r16: '8강', qf: '4강', sf: '결승' }[stageKey];
        const advanced = isLeg2 && tie.winnerId === USER_CLUB_ID;
        const eliminated = isLeg2 && Boolean(tie.winnerId) && tie.winnerId !== USER_CLUB_ID;
        const wonLeg = lgf > lga;
        const lostLeg = lgf < lga;
        const ourLateGoals = (legRes.events ?? []).filter(
          (ev) => ev.type === 'goal' && ev.teamId === USER_CLUB_ID && ev.minute >= 85,
        ).length;
        const koHasLateWinner = wonLeg && ourLateGoals > 0 && lgf - ourLateGoals <= lga;
        const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-uclko`, 4);

        const koPriority =
          stageKey === 'sf'
            ? (isLeg2 ? 109 : 104)
            : stageKey === 'qf'
              ? (isBigGiant ? 104 : 100)
              : isBigGiant
                ? 100
                : 96;

        const koHeadline = advanced
          ? pick(
              [
                `[${stageKo}] ${userClubName}, ${josa(tieOppName, '을/를')} 넘고 ${josa(nextStageKo, '으로/로')}… ${aggText}`,
                `${tieOppName} 돌려보낸 ${userClubName}, UCL ${nextStageKo} 간다 (${aggText})`,
              ],
              `${genKey}-uclko-h`,
            )
          : eliminated
            ? `${userClubName}, ${stageKo}에서 멈췄다… ${tieOppName}에 ${aggText}`
            : wonLeg
              ? `[${stageKo} 1차전] ${userClubName}, ${tieOppName}에 ${legScore} 승… 2차전은 앞선 채 시작`
              : lostLeg
                ? `[${stageKo} 1차전] ${userClubName}, ${tieOppName}에 ${legScore} 패… 2차전에서 뒤집어야 한다`
                : `[${stageKo} 1차전] ${userClubName}, ${josa(tieOppName, '과/와')} ${legScore} 무승부… 승부는 2차전으로`;

        newItems.push({
          id: `${genKey}-ucl-ko-${stageKey}-${isLeg2 ? 'l2' : 'l1'}`,
          round,
          competition: 'ucl',
          category: 'tactics',
          sourceLabel: `UEFA 챔피언스리그 · ${stageKo}`,
          priority: koPriority,
          topicKey: koTopicKey,
          headline: koHeadline,
          body: isLeg2
            ? `${stageKo} 2차전은 ${legScore}, ${aggText}${aggTied ? '까지 같아 끝까지 갔습니다' : '입니다'}. ${advanced ? `${josa(userClubName, '이/가')} ${nextStageKo}에 올랐고, 팀에서 가장 높은 평점은 ${legHeroText}입니다.` : `${josa(userClubName, '은/는')} ${tieOppName}에 막혀 올 시즌 챔피언스리그를 마쳤습니다.`}`
            : `${tieOppName}전 1차전 결과는 ${legScore}. 팀에서 가장 높은 평점은 ${legHeroText}입니다. 아직 2차전이 남았습니다.`,
          spoilerTag: isLeg2
            ? `${stageKo} ${advanced ? '통과' : '탈락'} · ${aggText}`
            : `${stageKo} 1차전 ${legScore} · 2차전 예정`,
          visualMeta: {
            kind: eliminated || lostLeg ? 'crisis_press' : koHasLateWinner ? 'dramatic_comeback' : 'ucl_knockout_night',
            leftLabel: userClubName,
            rightLabel: tieOppName,
            leftColor: userClubPrimaryColor,
            rightColor: tieOppColor,
            scoreText: legScore,
            ...heroMeta(legHero),
            badgeText: `${stageKo} · ${isLeg2 ? aggText : '1차전'}`,
            isWin: advanced || (!isLeg2 && wonLeg),
            isLoss: eliminated || (!isLeg2 && lostLeg),
          },
          comments: [
            {
              author: h1,
              text: advanced
                ? `${tieOppName} 상대로 ${josa(stageKo, '을/를')} 뚫어버리네 ㅋㅋㅋㅋ`
                : eliminated
                  ? `아 ${aggText} ㅠㅠ 그래도 ${stageKo}까지 온 거잖아. 고생했다`
                  : wonLeg
                    ? `1차전 ${legScore}! 2차전은 마음 좀 편하게 보겠다 ㅋㅋㅋ ${legHero.name} 최고다`
                    : lostLeg
                      ? `2차전 남았다!! 안 끝났다 끝까지 가보자`
                      : `1차전은 비겼고 2차전에서 끝내면 된다`,
              likes: 320 + (stableHash(`${genKey}-ukl1`) % 210),
            },
            {
              author: h2,
              text: eliminated || lostLeg
                ? isBigGiant
                  ? `${tieOppName} 진짜 세긴 세더라…`
                  : `챔스는 한 번 흐름 넘어가면 잡기 힘드네`
                : isBigGiant
                  ? `${tieOppName} 상대로 이렇게 싸운 거 실화냐 ㄷㄷ`
                  : `챔스 토너먼트는 90분 내내 손에 땀을 쥐게 하네`,
              likes: 196 + (stableHash(`${genKey}-ukl2`) % 130),
            },
            {
              author: h3,
              text: advanced && stageKey === 'sf'
                ? `ㄴ 이제 빅이어까지 딱 한 경기 남았다!!`
                : eliminated
                  ? `ㄴ 선수들도 제일 분할 거다. 박수 쳐주자`
                  : `ㄴ 다음 경기까지 푹 쉬게 해줘라. 다들 지쳤더라`,
              likes: 128 + (stableHash(`${genKey}-ukl3`) % 85),
              isReply: true,
            },
            {
              author: h4,
              text: eliminated || lostLeg
                ? `잠이 안 온다… 하이라이트는 못 보겠다`
                : `챔스 하는 날은 공기부터 다르다. 하이라이트 또 보는 중`,
              likes: 94 + (stableHash(`${genKey}-ukl4`) % 65),
            },
          ],
        });
        newPosts.push({
          id: `${genKey}-post-ucl-ko-${stageKey}-${isLeg2 ? 'l2' : 'l1'}`,
          round,
          competition: 'ucl',
          boardTag: advanced ? '개념글' : eliminated ? '속보' : '경기후기',
          title: advanced
            ? `[${stageKo}] ${tieOppName} ${aggText}!! ${stageKey === 'sf' ? '우리가 결승을 간다고?? ㄷㄷ' : `${nextStageKo} 간다 ㅋㅋ`}`
            : `[${stageKo}] ${userClubName} vs ${tieOppName} ${legScore} (${isLeg2 ? aggText : '1차전'}) 경기 후기`,
          author: h1,
          body: `${stageKo} ${isLeg2 ? `2차전(${legScore}, ${aggText})` : `1차전(${legScore})`} 보고 왔다. 상대는 ${tieOppName}, 우리 팀 최고 평점은 ${legHeroText}. 다들 어떻게 봤냐`,
          views: (stageKey === 'sf' ? 11200 : 7800) + (stableHash(`${genKey}-ukv`) % 3800),
          upvotes: (stageKey === 'sf' ? 540 : 320) + (stableHash(`${genKey}-uku`) % 220),
          downvotes: 14 + (stableHash(`${genKey}-ukd`) % 30),
          comments: [
            {
              author: h2,
              text: advanced
                ? `이러다 진짜 빅이어 드는 거 아니냐`
                : isLeg2
                  ? `올해는 여기까지네. 고생했다 진짜`
                  : lostLeg
                    ? `2차전에서 갚아 주자`
                    : `2차전도 이렇게만 하자`,
              likes: 184,
            },
            { author: h3, text: `ㄴ 챔스는 보기만 해도 피곤하다 ㅋㅋ`, likes: 112, isReply: true },
          ],
          topicKey: `post-ucl-ko-${stageKey}-${isLeg2 ? 'l2' : 'l1'}-s${seasonNumber}`,
        });
        handledByUclSpecial = true;
      }
    }
  }

  // v12.66: a "late winner" only when the goals from the 85th minute on actually turned the result
  // (2-0 with a second goal at 88' is not a last-gasp winner)
  const lateUserGoalCount = (lastUserMatch?.events ?? []).filter(
    (ev) => ev.type === 'goal' && ev.teamId === USER_CLUB_ID && ev.minute >= 85,
  ).length;
  const hasLateWinner = Boolean(
    lastUserMatch &&
      uGoals > oGoals &&
      uGoals - oGoals <= 2 &&
      lateUserGoalCount > 0 &&
      uGoals - lateUserGoalCount <= oGoals &&
      // an own goal has no scorer of ours to write the story about
      lateUserGoal?.scorerName,
  );

  // v12.91.0: in Europe the step number runs on after our last match; the same match is reported once
  const reportRound = competition === 'ucl' ? Math.min(8, lastUserMatch?.round ?? round) : round;
  const alreadyReportedUclMatch =
    competition === 'ucl' &&
    round > 8 &&
    existingPosts.some((p) => p.competition === 'ucl' && p.topicKey === `match-react-r${reportRound}`);
  const reportsLastMatch = Boolean(lastUserMatch) && !handledByUclSpecial && !alreadyReportedUclMatch;
  /** We sat this European round out (a bye, or already knocked out): the board has nothing new about us */
  const satOutUclRound =
    competition === 'ucl' && !reportsLastMatch && (uclMatchAlreadyTold || !handledByUclSpecial);

  if (lastUserMatch && reportsLastMatch) {
    const oppClubObj = clubsById.get(oppId);
    const oppClubColor = oppClubObj?.primaryColor ?? '#64748b';
    const oppStrength = oppClubObj
      ? (oppClubObj.att + oppClubObj.mid + oppClubObj.def) / 3
      : 78;
    const isStrongOpp = isUclComp
      ? oppStrength >= 83.5 || oppRank <= 8
      : oppRank <= 6 || oppStrength >= 82.5;
    const rankContextLabel = isUclComp
      ? `UCL 리그 페이즈 ${userRank}위`
      : `리그 ${userRank}위`;
    const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-match`, 4);

    if (hasLateWinner) {
      const heroName = lateUserGoal?.scorerName ?? ourHero?.name ?? lastUserMatch.momPlayerName;
      const heroObj = validSquad.find((p) => p.name === heroName) ?? momPlayerObj;
      const lateMin = lateUserGoal?.minute ?? 89;
      newItems.push({
        id: `${genKey}-our-comeback`,
        round,
        competition,
        category: 'media',
        sourceLabel: isUclComp
          ? 'UEFA 챔피언스리그 · 매치 리포트'
          : `${outlet} · 매치 리포트`,
        priority: isStrongOpp ? 99 : 96,
        topicKey: `comeback-r${reportRound}`,
        headline: pick(
          [
            `${lateMin}분 극장골! ${josa(heroName, '이/가')} 끝낸 ${oppName}전 ${scoreText}`,
            `${heroName}, ${lateMin}분에 터졌다… ${userClubName} ${scoreText} ${oppName}`,
            `먼저 일어선 관중들만 못 봤다, ${heroName} ${lateMin}분 결승골`,
          ],
          `${genKey}-cm-h`,
        ),
        body: `${lateMin}분, ${josa(heroName, '이/가')} 결승골을 넣었습니다. ${isHome ? '관중석이' : '원정 응원석이'} 뒤집어졌고, 승점 3점이 그대로 따라왔습니다.`,
        spoilerTag: `${lateMin}분 극장골 · ${rankContextLabel}`,
        visualMeta: {
          kind: 'dramatic_comeback',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: heroName,
          playerSeed: heroObj?.id ?? heroName,
          playerOvr: heroObj?.ovr,
          playerPosition: heroObj?.position,
          badgeText: `${lateMin}분 극장골`,
          isWin: true,
        },
        comments: [
          {
            author: h1,
            text: pick(
              [
                `${lateMin}분에 이걸 넣네 ㅋㅋㅋㅋㅋ 새벽에 소리 질렀다`,
                `비긴 줄 알고 양치하고 왔는데 이겨 있었음 ㅋㅋㅋ`,
                `${lateMin}분까지 안 끈 나 자신 칭찬한다`,
              ],
              `${genKey}-cml1-t`,
            ),
            likes: 342 + (stableHash(`${genKey}-cml1`) % 220),
          },
          {
            author: h2,
            text: `${heroName} 이름 오늘 밤새 부른다 ㅋㅋ`,
            likes: 214 + (stableHash(`${genKey}-cml2`) % 150),
          },
          {
            author: h3,
            text: `ㄴ ${oppName} 팬들 지금 TV 끄고 이불 뒤집어썼을 듯 ㅋㅋㅋ`,
            likes: 138 + (stableHash(`${genKey}-cml3`) % 95),
            isReply: true,
          },
          {
            author: h4,
            text: `끝까지 밀어붙인 게 통했네 ㄹㅇ`,
            likes: 96 + (stableHash(`${genKey}-cml4`) % 70),
          },
        ],
      });
    } else if (uGoals >= oGoals + 3 || (uGoals > oGoals && isStrongOpp)) {
      // A strong opponent beaten by one goal is not a rout: the wording follows the real margin
      const isRout = uGoals >= oGoals + 3;
      const heroNameNow = ourHero?.name ?? lastUserMatch.momPlayerName;
      const heroRatingNow = (ourHero?.rating ?? lastUserMatch.momRating).toFixed(1);
      const oppWithRank = !isUclComp && round >= 6 ? `${oppRank}위 ${oppName}` : oppName;
      const winHeadlines = isRout
        ? isUclComp
          ? [
              `[UCL] ${userClubName}, ${oppName} ${scoreText} 대파`,
              `${heroNameNow} 앞세운 ${userClubName}, UCL ${oppName}전 ${scoreText} 대승`,
              `유럽에서도 골 잔치… ${userClubName}, ${oppName}전 ${scoreText}`,
            ]
          : [
              `${userClubName}, ${oppName} ${scoreText} 대파`,
              `골 잔치 벌인 ${userClubName}, ${oppName}전 ${scoreText} 대승`,
              `${oppName} 골망 ${uGoals}번 흔들렸다… ${userClubName} ${scoreText}`,
            ]
        : isUclComp
          ? [
              `[UCL] ${userClubName}, ${oppName}전 ${scoreText} 승리`,
              `${userClubName}, UCL에서 ${oppName} 잡고 승점 3점… ${scoreText}`,
              `만만치 않은 ${josa(oppName, '을/를')} 넘었다… ${userClubName} UCL ${scoreText}`,
            ]
          : [
              `${userClubName}, ${oppWithRank} 꺾었다… ${scoreText}`,
              `${josa(oppName, '을/를')} 넘은 ${userClubName}, 승점 3점 (${scoreText})`,
              `${heroNameNow} 평점 ${heroRatingNow}… ${userClubName}, ${oppName}전 ${scoreText} 승리`,
            ];
      const bigWinVisualKind =
        // the picture is of the best player: a goalkeeper is shown making a save, never scoring
        momPlayerObj?.position === 'GK'
          ? 'gk_heroics'
          : uGoals >= 4 || (uGoals >= 3 && momPlayerObj?.position === 'FW')
            ? 'hattrick_blitz'
            : isUclComp
              ? 'ucl_knockout_night'
              : isStrongOpp
                ? 'derby_clash'
                : 'hattrick_blitz';
      newItems.push({
        id: `${genKey}-our-bigwin`,
        round,
        competition,
        category: 'tactics',
        sourceLabel: isUclComp
          ? 'UEFA 챔피언스리그 · 매치 리포트'
          : `${outlet} · 매치 리포트`,
        priority: isUclComp && isStrongOpp ? 97 : uGoals >= oGoals + 3 ? 94 : isStrongOpp ? 90 : 85,
        topicKey: `bigwin-r${reportRound}`,
        headline: pick(winHeadlines, `${genKey}-wh`),
        body: pick(
          [
            `${josa(userClubName, '이/가')} ${josa(oppName, '을/를')} ${josa(scoreText, '으로/로')} 이겼습니다. 팀에서 가장 높은 평점은 ${heroNameNow}(${heroRatingNow})입니다.`,
            `${heroNameNow}(평점 ${heroRatingNow})${josaOf(heroNameNow, '이/가')} 앞장섰습니다. 승점 3점을 챙긴 ${userClubName}의 순위는 ${rankContextLabel}입니다.`,
            `휘슬이 울리자 ${isHome ? '홈' : '원정'} 팬들이 선수 이름을 하나씩 불렀습니다. ${oppName}전 ${scoreText}, 순위는 ${rankContextLabel}입니다.`,
          ],
          `${genKey}-wb`,
        ),
        spoilerTag: `${rankContextLabel} · 최고 평점 ${heroNameNow} (${heroRatingNow})`,
        visualMeta: {
          kind: bigWinVisualKind,
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: heroNameNow,
          playerSeed: momPlayerObj?.id ?? heroNameNow,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: isRout ? (isUclComp ? 'UCL 대승' : '대승') : isUclComp ? 'UCL 강호전 승리' : '강호전 승리',
          isWin: true,
        },
        comments: [
          {
            author: h1,
            text: pick(
              [
                `${heroNameNow} 평점 ${heroRatingNow} 실화냐 ㅋㅋㅋ`,
                `오늘은 ${heroNameNow} 이름만 부르다 끝났다 ㅋㅋ`,
                `${heroNameNow} 유니폼 어디서 사냐 지금 당장`,
              ],
              `${genKey}-wl1-t`,
            ),
            likes: 274 + (stableHash(`${genKey}-wl1`) % 210),
          },
          {
            author: h2,
            text: isRout
              ? `${oppName} 수비수들 마지막엔 서로 얼굴만 보더라 ㅋㅋ`
              : pick(
                  [
                    `${oppName} 잡는 날은 야식 먹는 날이다 ㅋㅋ`,
                    `이런 팀 상대로 이기는 게 진짜 이기는 거지`,
                    `끝나는 순간 나도 모르게 박수 쳤다. 거실에 혼자 있는데`,
                  ],
                  `${genKey}-wl2-t`,
                ),
            likes: 168 + (stableHash(`${genKey}-wl2`) % 130),
          },
          {
            author: h3,
            text: isUclComp
              ? `ㄴ ${oppName} 이겼으면 이제 어디랑 붙어도 해볼 만하지 ㄷㄷ`
              : remainingRounds <= 5
                ? `ㄴ 시즌 막판에 이런 경기 나오니까 더 좋다`
                : `ㄴ 이대로면 올해 진짜 기대해도 되지 않냐 ㄷㄷ`,
            likes: 112 + (stableHash(`${genKey}-wl3`) % 95),
            isReply: true,
          },
          {
            author: h4,
            text: isRout ? `후반엔 그냥 편하게 봤다. 이런 날도 있어야지` : `가운데서 안 밀린 게 컸음. 감독 인정`,
            likes: 88 + (stableHash(`${genKey}-wl4`) % 65),
          },
        ],
      });
    } else if (uGoals < oGoals) {
      const lossMargin = oGoals - uGoals;
      const venueText = isHome ? '안방에서' : '원정에서';
      const lossHeadlines = isUclComp
        ? [
            `${userClubName}, UCL ${oppName}전 ${scoreText} 패배`,
            `${userClubName}, ${venueText} ${oppName}에 ${scoreText} 패… UCL ${userRank}위`,
            `[UCL] ${oppName}에 막힌 ${userClubName}… ${scoreText}`,
          ]
        : remainingRounds === 0
          ? [
              `${userClubName}, 최종전 ${oppName}에 ${scoreText} 패`,
              `마지막 경기에 웃지 못했다… ${userClubName}, ${oppName}전 ${scoreText}`,
              `${userClubName}, ${oppName}에 지고 시즌 마쳤다 (${scoreText})`,
            ]
          : remainingRounds <= 8
            ? [
                `갈 길 바쁜 ${userClubName}, ${oppName}에 ${scoreText} 덜미`,
                `${userClubName}, ${oppName}전 ${scoreText} 패… 남은 경기 ${remainingRounds}`,
                `${userClubName}, 시즌 막판 ${oppName}에 ${scoreText} 패`,
              ]
            : lossMargin >= 3
              ? [
                  `무너진 ${userClubName}, ${oppName}에 ${scoreText}`,
                  `${userClubName}, ${oppName}전 ${oGoals}실점… ${scoreText} 패`,
                  `고개 숙인 ${userClubName}, ${venueText} ${oppName}에 ${scoreText} 대패`,
                ]
              : round <= 5
                ? [
                    `초반부터 꼬였다… ${userClubName}, ${oppName}전 ${scoreText} 패`,
                    `${userClubName}, ${oppName}에 ${scoreText} 덜미`,
                    `${oppName}에 잡힌 ${userClubName}… ${scoreText}`,
                  ]
                : lossMargin === 1
                  ? [
                      `한 골이 모자랐다… ${userClubName}, ${oppName}전 ${scoreText} 패`,
                      `${userClubName}, ${venueText} ${oppName}에 ${scoreText} 패`,
                      `${oppName}에 잡힌 ${userClubName}… ${scoreText}`,
                    ]
                  : [
                      `고개 숙인 ${userClubName}, ${oppName}에 ${scoreText} 패`,
                      `${userClubName}, ${oppName}전 ${scoreText} 패배… 리그 ${userRank}위`,
                      `안 풀린 날… ${userClubName}, ${venueText} ${oppName}에 ${scoreText}`,
                    ];
      const timingRebuttalComment = isUclComp
        ? reportRound >= 8
          ? `ㄴ 이걸로 리그 페이즈 끝이네. ${userRank}위면 어떻게 되는 거냐`
          : `ㄴ 리그 페이즈 아직 남았음. 다음 경기 잡고 순위 올리자`
        : remainingRounds > 14
          ? `ㄴ 아직 ${userRank}위고 남은 경기 한참 많음 ㅋㅋ 한 경기 졌다고 끝난 거 아니다`
          : remainingRounds > 6
            ? `ㄴ 지금 ${userRank}위다. 다음 경기 이기면 또 금방 잊는다`
            : remainingRounds > 0
              ? `ㄴ 시즌 막판이라 승점 1점이 피 같은데… 남은 ${remainingRounds}경기 제발 ㅠㅠ`
              : `ㄴ 마지막 경기까지 이렇게 끝나네… 최종 ${userRank}위, 다들 고생했다 ㅠㅠ`;
      // v12.91.0: the medical-room picture needs a player who was really hurt, and it shows him
      const hurtEventNames = (lastUserMatch.events ?? [])
        .filter((ev) => ev.teamId === USER_CLUB_ID && /부상|경련|통증|메디컬/.test(ev.description))
        .map((ev) => ev.subOutName);
      const hurtPlayer = validSquad
        .filter((p) => injuredInLastMatch.includes(p.id) || hurtEventNames.includes(p.name))
        .sort((a, b) => b.ovr - a.ovr)[0];
      const lossFace = hurtPlayer ?? momPlayerObj;
      const lossBody = pick(
        [
          `${josa(userClubName, '이/가')} ${oppName}에 ${josa(scoreText, '으로/로')} 졌습니다. 선수들은 인사를 마치고 말없이 터널로 들어갔습니다.`,
          `휘슬이 울린 뒤에도 ${userClubName} 선수들은 한참 고개를 들지 못했습니다. ${oppName}전 결과는 ${scoreText}, 순위는 ${rankContextLabel}입니다.`,
          `${josa(ourHero?.name ?? lastUserMatch.momPlayerName, '이/가')} 분전했지만 결과를 바꾸지 못했습니다. ${userClubName}의 순위는 ${rankContextLabel}입니다.`,
        ],
        `${genKey}-lb`,
      );
      newItems.push({
        id: `${genKey}-our-loss`,
        round,
        competition,
        category: 'media',
        sourceLabel: isUclComp
          ? 'UEFA 챔피언스리그 · 매치 리포트'
          : `${outlet} · 매치 리포트`,
        priority: isStrongOpp ? 94 : oGoals - uGoals >= 2 ? 92 : 83,
        topicKey: `loss-r${reportRound}`,
        headline: pick(lossHeadlines, `${genKey}-lh`),
        body: hurtPlayer ? `${lossBody} 이 경기에서 ${josa(hurtPlayer.name, '이/가')} 다쳤습니다.` : lossBody,
        spoilerTag: `${rankContextLabel} · ${scoreText} 패`,
        visualMeta: {
          kind: hurtPlayer
            ? 'medical_injury_blow'
            : exposure && exposure.tier === 'danger'
              ? 'tactical_pressure'
              : 'crisis_press',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: lossFace?.name ?? userClubName,
          playerSeed: lossFace?.id ?? 'loss-player',
          playerOvr: lossFace?.ovr,
          playerPosition: lossFace?.position,
          badgeText: isUclComp ? 'UCL 패배' : `${round}R 패배`,
          isLoss: true,
        },
        comments: [
          {
            author: h1,
            text: pick(
              [
                `아니 ${oppName}한테 ${scoreText}… 오늘은 진짜 안 풀리더라`,
                `${scoreText} 보고 TV 껐다가 다시 켰다. 그대로더라`,
                `이긴 날보다 진 날이 왜 이렇게 기냐`,
              ],
              `${genKey}-ll1-t`,
            ),
            likes: 224 + (stableHash(`${genKey}-ll1`) % 180),
          },
          {
            author: h2,
            text: pick(
              [
                `세컨드볼을 다 내주는데 어떻게 이기냐…`,
                `상대가 우리보다 한 발씩 더 뛰었음. 인정`,
                uGoals >= 2 ? `${uGoals}골을 넣고도 지네. 뒤가 문제다 뒤가` : `골대 앞에서 조금만 침착했으면 ㅠㅠ`,
              ],
              `${genKey}-ll2-t`,
            ),
            likes: 158 + (stableHash(`${genKey}-ll2`) % 130),
          },
          {
            author: h3,
            text: timingRebuttalComment,
            likes: 94 + (stableHash(`${genKey}-ll3`) % 75),
            isReply: true,
          },
          {
            author: h4,
            text: pick(
              [
                `뛴 선수들도 속상하겠지… 그래도 화난다 ㅠㅠ`,
                `오늘 밤은 축구 얘기 금지다`,
                `내일 출근해서 놀림당할 생각하니 벌써 피곤하다`,
              ],
              `${genKey}-ll4-t`,
            ),
            likes: 76 + (stableHash(`${genKey}-ll4`) % 55),
          },
        ],
      });
    } else {
      const matchHeroText = ourHero ? `${ourHero.name}(${ourHero.rating.toFixed(1)})` : lastUserMatch.momPlayerName;
      const regularMatchVisualKind =
        uGoals > oGoals && momPlayerObj?.position === 'GK'
          ? 'gk_heroics'
          : uGoals > oGoals && uGoals >= 3
            ? 'hattrick_blitz'
            : isUclComp
              ? 'ucl_knockout_night'
              : uGoals > oGoals
                ? 'tactical_bigmatch'
                : 'derby_clash';
      newItems.push({
        id: `${genKey}-our-match`,
        round,
        competition,
        category: 'media',
        sourceLabel: isUclComp ? 'UEFA 챔피언스리그 리포트' : outlet,
        priority: isUclComp ? 84 : 77,
        topicKey: `match-r${reportRound}`,
        headline:
          uGoals > oGoals
            ? pick(
                [
                  `${userClubName}, ${josa(oppName, '을/를')} ${josa(scoreText, '으로/로')} 꺾고 승점 3점`,
                  `${ourHero?.name ?? userClubName} 앞세워 이겼다… ${userClubName}, ${oppName}전 ${scoreText}`,
                  `${userClubName}, ${isHome ? '안방에서' : '원정에서'} ${oppName}에 ${scoreText} 승`,
                ],
                `${genKey}-nh`,
              )
            : pick(
                [
                  `${userClubName}, ${josa(oppName, '과/와')} ${scoreText} 무승부`,
                  `${userClubName}-${oppName} ${scoreText}, 승점 1점씩 나눠 가졌다`,
                  `이기지도 지지도 않았다… ${userClubName}, ${oppName}전 ${scoreText}`,
                ],
                `${genKey}-nh`,
              ),
        body:
          uGoals > oGoals
            ? `승점 3점을 챙긴 ${userClubName}의 순위는 ${rankContextLabel}입니다. 팀에서 가장 높은 평점은 ${matchHeroText}입니다.`
            : `승점 1점을 더한 ${userClubName}의 순위는 ${rankContextLabel}입니다. 팀에서 가장 높은 평점은 ${matchHeroText}입니다.`,
        spoilerTag: `${rankContextLabel} · ${scoreText}`,
        visualMeta: {
          kind: regularMatchVisualKind,
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: ourHero?.name ?? lastUserMatch.momPlayerName,
          playerSeed: momPlayerObj?.id ?? lastUserMatch.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: `${isUclComp ? `UCL ${reportRound}차전` : `${round}R`} · ${uGoals > oGoals ? '승리' : '무승부'}`,
          isWin: uGoals > oGoals,
        },
        comments: [
          {
            author: h1,
            text:
              uGoals > oGoals
                ? pick(
                    [
                      `승점 3점 챙겼으면 됐다 ㅋㅋ`,
                      `이기는 게 제일 좋은 피로회복제다`,
                      `어떻게 이겼는지는 내일이면 다 까먹는다. 이긴 게 중요`,
                    ],
                    `${genKey}-nl1-t`,
                  )
                : pick(
                    [
                      `아 이거 이길 수 있었는데 ㅠㅠ 승점 2점 날린 느낌`,
                      `비긴 날은 기분을 어떻게 해야 될지 모르겠다`,
                      `지는 것보단 낫다고 스스로 달래는 중`,
                    ],
                    `${genKey}-nl1-t`,
                  ),
            likes: 118 + (stableHash(`${genKey}-nl1`) % 95),
          },
          {
            author: h2,
            text: isUclComp
              ? reportRound >= 8
                ? `UCL 리그 페이즈 ${userRank}위로 끝났네. 여기까진 고생했다`
                : userRank <= 8
                  ? `UCL ${userRank}위면 16강 직행도 보인다`
                  : `UCL ${userRank}위… 조금만 더 올라가자`
              : remainingRounds === 0
                ? `최종 ${userRank}위네. 한 시즌 금방 갔다`
                : userRank <= 4
                  ? `${userRank}위면 괜찮다 이대로 가자`
                  : userRank <= Math.ceil(standings.length / 2)
                    ? `${userRank}위… 조금만 더 올라가자`
                    : `${userRank}위는 우리 자리가 아니다`,
            likes: 74 + (stableHash(`${genKey}-nl2`) % 65),
          },
          {
            author: h3,
            text:
              remainingRounds === 0
                ? `ㄴ 다들 고생했다. 푹 쉬고 보자`
                : `ㄴ 다음 경기는 몇 명 쉬게 해줘라. 다리가 무겁더라`,
            likes: 51 + (stableHash(`${genKey}-nl3`) % 45),
            isReply: true,
          },
        ],
      });
    }
  }

  // ── E) DIVERSE NON-REPETITIVE COMMUNITY BOARD POSTS (2~3 Fresh Angles Every Round!) ──
  // Slot 1: Match reaction post (Late winner / Big win / Shock loss / Normal match) — guaranteed unique template
  if (lastUserMatch && reportsLastMatch) {
    const isLastLeagueRound = competition === 'league' && remainingRounds === 0;
    const matchPool = hasLateWinner
      ? DRAMATIC_COMEBACK_TEMPLATES
      : isLastLeagueRound
        ? FINAL_ROUND_TEMPLATES
        : uGoals >= oGoals + 3 || (uGoals > oGoals && oppRank <= 6)
          ? [...BIG_WIN_TEMPLATES, ...KEEPER_HERO_TEMPLATES]
          : uGoals < oGoals
            ? LOSS_TEMPLATES
            : [...NORMAL_MATCH_TEMPLATES, ...KEEPER_HERO_TEMPLATES];
    const tpl = pickUnusedTemplate(matchPool, recentPostTemplateIds, `${genKey}-cmatch`, baseCtx);
    recentPostTemplateIds.add(tpl.id);
    newPosts.push(
      instantiateCommunityPost({
        template: tpl,
        ctx: baseCtx,
        id: `${genKey}-post-match`,
        round,
        competition,
        topicKey: `match-react-r${reportRound}`,
        seed: `${genKey}-post-match`,
      }),
    );
  }

  // ── E0) v11.3.0 TITLE RACE (six-pointer preview / reaction / standings drama) — max 2 items + 1 post ──
  const storyTracker = createUsedTemplateTracker(
    dynastyUsedTemplateIds,
    prevFeed?.usedTemplateIds,
  );
  const titleRace =
    competition === 'league'
      ? buildTitleRaceStories({
          genKey,
          round,
          totalRounds,
          userClubName,
          userClubPrimaryColor,
          clubs,
          aiRosters,
          standings,
          fixtures,
          lastUserMatch,
          allPlayerStats,
          squad: validSquad,
          existingItems,
          tracker: storyTracker,
        })
      : null;
  if (titleRace) {
    newItems.push(...titleRace.items);
    newPosts.push(...titleRace.posts);
  }
  const hasTitleRacePost = Boolean(titleRace && titleRace.posts.length > 0);

  // Slot 2 & 3: Build a ranked queue of diverse non-match community topics and pick 1~2 NOT used recently!
  const secondaryCandidates: Array<{
    topicKey: string;
    pool: readonly CommunityPostTemplate[];
    ctx: CommunityTemplateContext;
    weight: number;
  }> = [];

  /** Facts about the player a post is written about (the shared context describes our top scorer) */
  const aboutPlayer = (p: Player) => ({
    playerPlayedLast: playedLastMatch(p.id),
    playerIsGk: p.position === 'GK',
  });

  // 1) Adapting signing slump controversy
  const adaptingPlayers = validSquad.filter((p) => (playerAdaptationMatches[p.id] ?? 0) > 0);
  const adaptingSlump = adaptingPlayers.find((p) => {
    const r = lastUserMatch?.playerRatings.find((pr) => pr.playerId === p.id);
    return r && r.rating <= 6.7 && r.goals === 0 && r.assists === 0;
  });
  if (adaptingSlump) {
    secondaryCandidates.push({
      topicKey: `flop-${adaptingSlump.id}`,
      pool: ADAPTING_FLOP_TEMPLATES,
      ctx: {
        ...baseCtx,
        player: adaptingSlump.name,
        playerOvr: adaptingSlump.ovr,
        ...aboutPlayer(adaptingSlump),
        remAdapt: playerAdaptationMatches[adaptingSlump.id] ?? 1,
      },
      weight: 95,
    });
  }

  // 2) Mega Awakening / Premonition Training post
  if (megaAwakened) {
    secondaryCandidates.push({
      topicKey: `mega-post-${megaAwakened.id}`,
      pool: [TRAINING_AND_VET_TEMPLATES[0]],
      ctx: {
        ...baseCtx,
        player: megaAwakened.name,
        ...aboutPlayer(megaAwakened),
        playerOvr:
          megaAwakened.awakening!.originalOvr + megaAwakened.awakening!.ovrGain,
        ovrBefore: megaAwakened.awakening!.originalOvr,
        ovrGain: megaAwakened.awakening!.ovrGain,
      },
      weight: 92,
    });
  } else if (premonitionPlayers.length > 0) {
    secondaryCandidates.push({
      topicKey: `prem-post-${premonitionPlayers[0].id}`,
      pool: [TRAINING_AND_VET_TEMPLATES[1]],
      ctx: {
        ...baseCtx,
        player: premonitionPlayers[0].name,
        ...aboutPlayer(premonitionPlayers[0]),
        playerOvr: premonitionPlayers[0].ovr,
        playerAge: getPlayerAge(premonitionPlayers[0]),
      },
      weight: 84,
    });
  }

  // 2b) Homegrown youth graduate hype post
  const youthGrad = validSquad.find((p) => youthGraduateIds.includes(p.id));
  if (youthGrad) {
    secondaryCandidates.push({
      topicKey: `youth-grad-${youthGrad.id}`,
      pool: YOUTH_DEBUT_TEMPLATES,
      ctx: {
        ...baseCtx,
        player: youthGrad.name,
        ...aboutPlayer(youthGrad),
        playerAge: getPlayerAge(youthGrad),
        playerOvr: youthGrad.ovr,
      },
      weight: 79,
    });
  }

  // 2c) Touchline tactics / substitution debate post
  if (lastUserMatch && uGoals >= oGoals) {
    secondaryCandidates.push({
      topicKey: `touchline-r${Math.floor(round / 2)}`,
      pool: TOUCHLINE_TACTICS_TEMPLATES,
      ctx: baseCtx,
      weight: 74,
    });
  }

  // 3) Rival big club slump post
  if (slumpingAceClubs.length > 0) {
    const sl = pick(slumpingAceClubs, `${genKey}-slump-post`);
    secondaryCandidates.push({
      topicKey: `slump-${sl.clubName}`,
      pool: RIVAL_SLUMP_TEMPLATES,
      ctx: {
        ...baseCtx,
        otherClub: sl.clubName,
        otherRank: sl.rank,
        otherPlayer: sl.ace.name,
        playerOvr: sl.ace.ovr,
      },
      weight: nearTransferWindow ? 90 : 76,
    });
  }

  // 4) Tactics exposure warning post
  if (exposure.tier === 'danger' || exposure.tier === 'warning') {
    secondaryCandidates.push({
      topicKey: `tac-warn-${formation}-${activeTactic}`,
      pool: TACTICS_ALERT_TEMPLATES,
      ctx: baseCtx,
      weight: exposure.tier === 'danger' ? 88 : 70,
    });
  }

  // 5) Golden Boot / Assist League Race (only if our top scorer hasn't been posted recently!)
  if (ourTopScorer && ourTopScorer.st!.goals >= 4) {
    secondaryCandidates.push({
      topicKey: `golden-${ourTopScorer.p.id}`,
      pool: GOLDEN_RACE_TEMPLATES,
      ctx: {
        ...baseCtx,
        player: ourTopScorer.p.name,
        playerOvr: ourTopScorer.p.ovr,
        playerRating: ourTopScorer.st!.avgRating.toFixed(2),
        goals: ourTopScorer.st!.goals,
        assists: ourTopScorer.st!.assists,
        otherClub: rivalTopScorer?.club.name ?? baseCtx.otherClub,
        otherPlayer: rivalTopScorer?.p.name ?? baseCtx.otherPlayer,
        otherGoals: rivalTopScorer?.st?.goals ?? baseCtx.otherGoals,
      },
      weight: 78,
    });
  }

  // 6) Unsung Hero (GK / Defender / Assist Machine) — rotates spotlight away from top scorer!
  if (unsungHero) {
    secondaryCandidates.push({
      topicKey: `unsung-${unsungHero.p.id}`,
      pool: UNSUNG_HERO_TEMPLATES,
      ctx: {
        ...baseCtx,
        player: unsungHero.p.name,
        ...aboutPlayer(unsungHero.p),
        playerOvr: unsungHero.p.ovr,
        playerRating: unsungHero.st!.avgRating.toFixed(2),
        assists: unsungHero.st!.assists,
        cleanSheets: unsungHero.st!.cleanSheets,
      },
      weight: 75,
    });
  }

  // ── E) v11.4.0 CLUB COMMERCIAL, SEVERE SQUAD EXODUS & MATCHDAY TICKET NEWS ──
  const unseenCommercialCue = pendingCommercialNews.find(
    (cue) => !allSeenNewsTopicKeys.has(`commercial-${cue.id}`),
  );
  if (unseenCommercialCue) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-com`, 3);
    // v12.91.0: turning a deal down, or spending on the stands, is not income — and not a leak either
    const isGoodwill =
      unseenCommercialCue.tone === 'positive' && unseenCommercialCue.deferredCashDeltaM <= 0;
    const isDeficit =
      !isGoodwill &&
      (unseenCommercialCue.tone === 'deficit' || unseenCommercialCue.deferredCashDeltaM < 0);
    const isScandal = unseenCommercialCue.tone === 'scandal';
    const cashTag =
      unseenCommercialCue.deferredCashDeltaM > 0
        ? `오프시즌 정산 +€${unseenCommercialCue.deferredCashDeltaM}M`
        : unseenCommercialCue.deferredCashDeltaM < 0
          ? `오프시즌 정산 -€${Math.abs(unseenCommercialCue.deferredCashDeltaM)}M`
          : unseenCommercialCue.ticketRevenueDeltaM !== 0
            ? `티켓 수익 ${unseenCommercialCue.ticketRevenueDeltaM > 0 ? `+€${unseenCommercialCue.ticketRevenueDeltaM}M` : `-€${Math.abs(unseenCommercialCue.ticketRevenueDeltaM)}M`}`
            : '구단 경영';
    newItems.push({
      id: `${genKey}-commercial-${unseenCommercialCue.id}`,
      round,
      competition,
      category: 'media',
      sourceLabel: `${outlet} · 구단 살림`,
      priority: isDeficit || isScandal ? 95 : 88,
      topicKey: `commercial-${unseenCommercialCue.id}`,
      headline: unseenCommercialCue.headline,
      body: `${unseenCommercialCue.reactionText}${unseenCommercialCue.deferredCashDeltaM !== 0 ? ' 이 돈은 시즌이 끝난 뒤 정산됩니다.' : ''}`,
      spoilerTag: cashTag,
      visualMeta: {
        kind: isDeficit || isScandal ? 'crisis_press' : isGoodwill ? 'stadium_sellout' : 'commercial_deal',
        leftColor: userClubPrimaryColor,
        playerName: userClubName,
        playerSeed: unseenCommercialCue.id,
        badgeText: isScandal && !isDeficit ? `여론 논란 · ${cashTag}` : cashTag,
      },
      comments: [
        {
          author: h1,
          text: isDeficit
            ? `아니 여기서 돈이 새냐고 ㅠㅠ${seasonNumber < 3 ? ' 여름에 누구 하나 팔아야 되는 거 아니냐' : ''}`
            : isScandal
              ? `팬 게시판 난리 났네… 돈도 좋은데 선은 지켜야지`
              : isGoodwill
                ? `이건 잘했다. 돈으로 못 사는 것도 있는 거지`
                : `구단 장사 잘하네 ㅋㅋ 이 돈 어디다 쓸지 벌써 궁금하다`,
          likes: 185 + (stableHash(`${genKey}-cml1`) % 150),
        },
        {
          author: h2,
          text: isDeficit
            ? `안전하게 갔으면 됐을 텐데 욕심부리다 이렇게 되네 ㅋㅋ`
            : isScandal
              ? `결정한 사람은 오늘 댓글 안 보는 게 좋겠다`
              : isGoodwill
                ? `보드진 칭찬하는 날이 다 오네 ㅋㅋ`
                : `이런 뉴스는 매주 나와도 환영이다`,
          likes: 112 + (stableHash(`${genKey}-cml2`) % 95),
        },
        {
          author: h3,
          text: isDeficit
            ? `ㄴ 상금으로 메꾸면 되지. 경기나 이기자`
            : isScandal
              ? `ㄴ 이겨야 조용해진다. 결과로 보여줘라`
              : isGoodwill
                ? `ㄴ 이제 이기기만 하면 완벽함`
                : seasonNumber < 3
                  ? `ㄴ 제발 선수 사는 데 써줘라…`
                  : `ㄴ 번 돈으로 응원석 의자나 좀 갈아줘라`,
          likes: 76 + (stableHash(`${genKey}-cml3`) % 65),
          isReply: true,
        },
      ],
    });

    const comPool = isDeficit
      ? COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-def-'))
      : isScandal
        ? COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-scan-'))
        : isGoodwill
          ? COMMERCIAL_NO_DEAL_TEMPLATES
          : unseenCommercialCue.tone === 'mixed'
          ? COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-mix-'))
          : COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-pos-'));
    secondaryCandidates.push({
      topicKey: `com-post-${unseenCommercialCue.id}`,
      pool: comPool.length > 0 ? comPool : COMMERCIAL_EVENT_TEMPLATES,
      ctx: {
        ...baseCtx,
        commercialHeadline: unseenCommercialCue.headline,
        commercialCashDeltaM: unseenCommercialCue.deferredCashDeltaM,
        commercialTone: unseenCommercialCue.tone,
      },
      weight: 96,
    });
  }

  // Severe-only Squad Identity / Line Dismantling Fan Exodus news (6R cooldown)
  const hasRecentExodusNews = existingItems.some(
    (it) =>
      it.topicKey?.startsWith('squad-exodus-') && Math.abs(round - it.round) <= 6,
  );
  if (
    matchdayBreakdown &&
    matchdayBreakdown.squadIdentityPenaltyM < 0 &&
    !hasRecentExodusNews
  ) {
    const line = matchdayBreakdown.dismantledLine;
    const departedNamesStr = departedCorePlayers
      .slice(-3)
      .map((d) => d.name)
      .join('·');
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-exodus`, 3);
    const exodusHeadline =
      line === 'DF'
        ? pick(
            [
              `수비수가 또 떠났다… ${userClubName}, 헐거워진 뒷문에 팬들 한숨`,
              `그 수비진은 다 어디로 갔나, ${userClubName} 팬들이 묻는다`,
            ],
            `${genKey}-exdf`,
          )
        : line === 'FW'
          ? pick(
              [
                `골 넣던 선수들이 떠났다… ${userClubName} 팬들 "누굴 보러 가나"`,
                `${userClubName}, 공격수 연쇄 이탈… 홈 티켓도 덜 팔린다`,
              ],
              `${genKey}-exfw`,
            )
          : line === 'MF'
            ? `${userClubName} 중원, 아는 얼굴이 사라졌다… 팬들 "정들 틈이 없다"`
            : seasonTurnoverCount >= 5
              ? pick(
                  [
                    `"아직 이름도 못 외웠는데"… 한 시즌에 ${seasonTurnoverCount}명 바꾼 ${userClubName}`,
                    `시즌에만 ${seasonTurnoverCount}명 교체, ${userClubName} 홈 관중석에 빈자리가 는다`,
                  ],
                  `${genKey}-exch`,
                )
              : `"그 선수까지 보내나"… ${departedNamesStr || '주축들'} 떠난 ${userClubName}, 팬들 서운함`;

    newItems.push({
      id: `${genKey}-squad-exodus`,
      round,
      competition,
      category: 'media',
      sourceLabel: `${outlet} · 팬 리포트`,
      priority: 93,
      topicKey: `squad-exodus-${line ?? 'churn'}-${departedCorePlayers.length}`,
      headline: exodusHeadline,
      body: `${departedNamesStr ? `${josa(departedNamesStr, '을/를')} 포함해 ` : ''}정든 선수들이 잇따라 떠났습니다. 오래 응원한 팬들 사이에서 서운하다는 말이 나오고, 홈 티켓도 덜 팔립니다.`,
      spoilerTag: `팬 실망 · 티켓 -€${Math.abs(matchdayBreakdown.squadIdentityPenaltyM)}M`,
      visualMeta: {
        kind: 'crisis_press',
        leftColor: userClubPrimaryColor,
        playerName: departedCorePlayers[departedCorePlayers.length - 1]?.name ?? userClubName,
        playerSeed: `exodus-${round}`,
        badgeText: `팬 실망 · 티켓 -€${Math.abs(matchdayBreakdown.squadIdentityPenaltyM)}M`,
      },
      comments: [
        {
          author: h1,
          text:
            line === 'DF'
              ? `수비진 이름 외우는 재미로 봤는데 이제 누가 누군지 모르겠다 ㅠㅠ`
              : line === 'FW'
                ? `공격수들 보러 직관 다녔는데 다 보내버리면 어쩌라고 진짜…`
                : `이름 새긴 유니폼 벌써 세 벌째다. 이제 등번호만 새겨야 되나`,
          likes: 218 + (stableHash(`${genKey}-exl1`) % 180),
        },
        {
          author: h2,
          text: `보강하는 건 좋은데 정든 선수 몇 명은 남겨놔라 좀`,
          likes: 146 + (stableHash(`${genKey}-exl2`) % 120),
        },
        {
          author: h3,
          text: `ㄴ 남은 선수들이라도 끝까지 지키자. 유스 애들도 제발`,
          likes: 94 + (stableHash(`${genKey}-exl3`) % 75),
          isReply: true,
        },
      ],
    });

    const exodusPool =
      line === 'DF'
        ? SQUAD_EXODUS_TEMPLATES.filter((t) => t.id.startsWith('ex-df') || t.id.startsWith('ex-core'))
        : line === 'FW'
          ? SQUAD_EXODUS_TEMPLATES.filter((t) => t.id.startsWith('ex-fw') || t.id.startsWith('ex-core'))
          : line === 'MF'
            ? SQUAD_EXODUS_TEMPLATES.filter((t) => t.id.startsWith('ex-mf') || t.id.startsWith('ex-core'))
            : SQUAD_EXODUS_TEMPLATES;
    secondaryCandidates.push({
      topicKey: `exodus-post-${line ?? 'churn'}`,
      pool: exodusPool,
      ctx: {
        ...baseCtx,
        turnoverCount: seasonTurnoverCount,
        departedNames: departedNamesStr || undefined,
      },
      weight: 94,
    });
  }

  // Matchday Ticket Boom / Slump news (5R cooldown)
  const hasRecentTicketNews = existingItems.some(
    (it) =>
      (it.topicKey === 'ticket-boom' || it.topicKey === 'ticket-slump') &&
      Math.abs(round - it.round) <= 5,
  );
  if (matchdayBreakdown && round >= 4 && !hasRecentTicketNews) {
    const isTicketBoom =
      matchdayBreakdown.currentSelloutStreak >= 3 ||
      (matchdayBreakdown.avgAttendancePct >= 93 && uGoals > oGoals) ||
      (isHome &&
        uGoals - oGoals >= 3 &&
        matchdayBreakdown.goalsPerMatch >= 2.0 &&
        matchdayBreakdown.avgAttendancePct >= 85);
    const isTicketSlump =
      !isTicketBoom &&
      matchdayBreakdown.squadIdentityPenaltyM === 0 &&
      // fans can be angry with the club and still fill the ground: no empty seats, no story about them
      matchdayBreakdown.avgAttendancePct <= 80 &&
      (matchdayBreakdown.fanSentiment === 'boycott' ||
        (matchdayBreakdown.fanSentiment === 'restless' && uGoals <= 1 && oGoals > uGoals));

    if (isTicketBoom) {
      const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tkb`, 3);
      const starName = ourTopScorer?.p.name ?? momPlayerObj?.name ?? '에이스';
      const seats = matchdayBreakdown;
      const boomHeadlines = [
        seats.selloutCount > 0
          ? `${userClubName} 홈구장, 올 시즌 매진만 ${seats.selloutCount}번`
          : `${userClubName} 홈구장, 관중석이 차오른다… 평균 ${seats.avgAttendancePct}%`,
        seats.selloutCount > 0
          ? `평균 관중률 ${seats.avgAttendancePct}%… ${userClubName} 표 구하기 경쟁`
          : `평균 관중률 ${seats.avgAttendancePct}%… ${userClubName} 홈경기에 사람이 모인다`,
        `${starName} 유니폼이 잘 팔린다… ${userClubName} 홈 티켓도 호조`,
      ];
      newItems.push({
        id: `${genKey}-ticket-boom`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 관중석 리포트`,
        priority: 85,
        topicKey: 'ticket-boom',
        headline: pick(boomHeadlines, `${genKey}-tkbh`),
        body: `${userClubName}의 홈 평균 관중률은 ${seats.avgAttendancePct}%${seats.selloutCount > 0 ? `, 매진은 ${seats.selloutCount}번` : ''}입니다. ${
          remainingRounds > 0
            ? `이대로면 시즌 뒤 티켓 수익 €${seats.totalMatchdayRevenueM}M이 들어옵니다.`
            : `올 시즌 티켓 수익은 €${seats.totalMatchdayRevenueM}M입니다.`
        }`,
        spoilerTag: `예상 티켓 수익 €${matchdayBreakdown.totalMatchdayRevenueM}M · 관중률 ${matchdayBreakdown.avgAttendancePct}%`,
        visualMeta: {
          kind: 'stadium_sellout',
          leftColor: userClubPrimaryColor,
          playerName: starName,
          playerSeed: ourTopScorer?.p.id ?? 'tk-star',
          badgeText: `${seats.selloutCount > 0 ? `매진 ${seats.selloutCount}회` : `관중률 ${seats.avgAttendancePct}%`} · 예상 €${seats.totalMatchdayRevenueM}M`,
        },
        comments: [
          {
            author: h1,
            text:
              seats.selloutCount > 0
                ? `표 구하기 진짜 힘들다 ㅠㅠ 매진 뜬 날은 예매 창 열자마자 끝나 있더라`
                : `요즘 홈경기 분위기 좋더라. 노래 따라 부르다 목 다 쉼`,
            likes: 172 + (stableHash(`${genKey}-tbl1`) % 130),
          },
          {
            author: h2,
            text: `골 들어가는 거 보러 가는 거지 뭐. 요즘은 돈이 안 아깝다 ㅋㅋ`,
            likes: 118 + (stableHash(`${genKey}-tbl2`) % 90),
          },
          {
            author: h3,
            text:
              seasonNumber < 3
                ? `ㄴ 이 돈으로 제발 우리 선수들 재계약부터 하자`
                : `ㄴ 번 돈으로 원정 버스나 좀 늘려주라`,
            likes: 88 + (stableHash(`${genKey}-tbl3`) % 70),
            isReply: true,
          },
        ],
      });
      secondaryCandidates.push({
        topicKey: `tk-boom-post-r${Math.floor(round / 5)}`,
        pool: TICKET_SELLOUT_TEMPLATES,
        ctx: {
          ...baseCtx,
          player: starName,
          attendancePct: matchdayBreakdown.avgAttendancePct,
          selloutStreak: matchdayBreakdown.currentSelloutStreak,
        },
        weight: 87,
      });
    } else if (isTicketSlump) {
      const [h1, h2] = pickDistinctHandles(`${genKey}-tks`, 2);
      newItems.push({
        id: `${genKey}-ticket-slump`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 현장 리포트`,
        priority: 80,
        topicKey: 'ticket-slump',
        headline: pick(
          [
            `"티켓값 아깝다" 빈자리 늘어난 ${userClubName} 홈구장`,
            `${userClubName} 평균 관중률 ${matchdayBreakdown.avgAttendancePct}%… 응원 소리도 작아졌다`,
          ],
          `${genKey}-tksh`,
        ),
        body:
          matchdayBreakdown.commercialTicketDeltaM <= -4
            ? `구단이 벌인 일에 팬들이 등을 돌리면서 홈구장에 빈자리가 늘었습니다. 다시 부르려면 이기는 경기가 필요합니다.`
            : `홈구장에 빈자리가 눈에 띕니다. 팬들을 부르려면 이기는 경기가 필요합니다.`,
        spoilerTag: `평균 관중률 ${matchdayBreakdown.avgAttendancePct}%`,
        visualMeta: {
          kind: 'crisis_press',
          leftColor: userClubPrimaryColor,
          playerName: userClubName,
          playerSeed: `tks-${round}`,
          badgeText: `관중률 ${matchdayBreakdown.avgAttendancePct}%`,
        },
        comments: [
          {
            author: h1,
            text: `왕복 네 시간 걸려 갔다 왔는데 옆자리가 텅 비어 있더라… 가방이랑 같이 봤다`,
            likes: 124 + (stableHash(`${genKey}-tsl1`) % 95),
          },
          {
            author: h2,
            text:
              remainingRounds > 0
                ? `몇 번 이기면 또 꽉 찬다. 다음 홈 경기는 꼭 잡자`
                : `이기면 또 다 돌아온다. 그게 축구지`,
            likes: 82 + (stableHash(`${genKey}-tsl2`) % 65),
          },
        ],
      });
      secondaryCandidates.push({
        topicKey: `tk-slump-post-r${Math.floor(round / 5)}`,
        pool: TICKET_SLUMP_TEMPLATES,
        ctx: {
          ...baseCtx,
          attendancePct: matchdayBreakdown.avgAttendancePct,
        },
        weight: 82,
      });
    }
  }

  // 7) Title / Top 4 Standings Race Drama (skipped in opening 5 rounds, UCL, or when a six-pointer post ran)
  if (!hasTitleRacePost && competition === 'league' && round >= 6) {
    secondaryCandidates.push({
      topicKey: `title-race-r${Math.floor(round / 3)}`,
      pool: TITLE_RACE_TEMPLATES,
      ctx: baseCtx,
      weight: 72,
    });
  }

  // 8) Aging veteran post
  const agingVet = validSquad.find((p) => !p.isLegend && getPlayerAge(p) >= 33);
  if (agingVet) {
    secondaryCandidates.push({
      topicKey: `vet-${agingVet.id}`,
      pool: [TRAINING_AND_VET_TEMPLATES[2]],
      ctx: {
        ...baseCtx,
        player: agingVet.name,
        ...aboutPlayer(agingVet),
        playerAge: getPlayerAge(agingVet),
        playerOvr: agingVet.ovr,
      },
      weight: 66,
    });
  }

  // Prioritize candidates whose topicKey has NOT appeared in the last 4 rounds!
  const rankedSecondary = secondaryCandidates
    // a topic none of whose posts is true this round is not a topic
    .filter((cand) => cand.pool.some((t) => templateFits(t, cand.ctx)))
    .map((cand) => ({
      ...cand,
      effectiveWeight:
        cand.weight +
        (recentPostTopicKeys.has(cand.topicKey) ? -60 : 25) +
        (stableHash(`${genKey}-${cand.topicKey}`) % 18),
    }))
    .sort((a, b) => b.effectiveWeight - a.effectiveWeight);

  const targetSecondaryCount = satOutUclRound ? 0 : newPosts.length >= 2 ? 1 : 2;
  for (const cand of rankedSecondary.slice(0, targetSecondaryCount)) {
    const tpl = pickUnusedTemplate(
      cand.pool,
      recentPostTemplateIds,
      `${genKey}-${cand.topicKey}`,
      cand.ctx,
    );
    recentPostTemplateIds.add(tpl.id);
    recentPostTopicKeys.add(cand.topicKey);
    newPosts.push(
      instantiateCommunityPost({
        template: tpl,
        ctx: cand.ctx,
        id: `${genKey}-post-${cand.topicKey}`,
        round,
        competition,
        topicKey: cand.topicKey,
        seed: `${genKey}-${cand.topicKey}`,
      }),
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // v12.4.0: Pre-seeded transfer rumors (100% synced with actual listings),
  // academy breakthroughs, youth call-up debuts, loans & big cash sales
  // ═══════════════════════════════════════════════════════════════════════════
  const existingTopicKeys = new Set(
    existingItems.map((it) => it.topicKey).filter((k): k is string => Boolean(k)),
  );
  const existingPostKeys = new Set(
    existingPosts.map((p) => p.topicKey).filter((k): k is string => Boolean(k)),
  );
  const leagueMedia = MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl;

  if (
    competition === 'league' &&
    upcomingTransferHints &&
    // the last season has no summer market
    !(upcomingTransferHints.windowType === 'summer' && seasonNumber >= 3)
  ) {
    const { windowType, targetWindowRound, seededBargains, seededMegaOffer } =
      upcomingTransferHints;
    const isPreWindow =
      round >= Math.max(1, targetWindowRound - 5) && round < targetWindowRound;

    if (isPreWindow) {
      const winKo = windowType === 'winter' ? '겨울' : '여름';
      // the summer market opens after the season, not in a league round
      const winWhen = windowType === 'winter' ? `${targetWindowRound}R 겨울` : '여름';
      const winWhenShort = windowType === 'winter' ? `${targetWindowRound}R` : '여름';
      // Pick 1 unpublished bargain hint per round so rumors drip naturally across 14~18R / 33~37R
      const nextBargain = seededBargains.find(
        (b) =>
          !existingTopicKeys.has(`hint-bargain-${windowType}-${b.playerId}`) &&
          // he has not moved since the rumour was settled
          (actualClubNameByPlayerId.get(b.playerId) ?? b.clubName) === b.clubName,
      );
      if (nextBargain) {
        const topicKey = `hint-bargain-${windowType}-${nextBargain.playerId}`;
        const isUnhappy = nextBargain.hintKind === 'unhappy_playtime';
        const headline = isUnhappy
            ? `${nextBargain.playerName}, 출전 시간 불만… ${nextBargain.clubName}, ${winKo}에 싸게 내놓나`
            : `${nextBargain.clubName}, 부진한 ${nextBargain.playerName} 몸값 낮춘다`;
          const body = isUnhappy
            ? `${nextBargain.playerName}(OVR ${nextBargain.ovr})${josaOf(nextBargain.playerName, '이/가')} 출전 시간 문제로 ${nextBargain.clubName} 코치진과 틀어졌습니다. ${winWhen} 이적시장에서 싼값에 나올 수 있습니다.`
            : `${nextBargain.clubName}에서 폼이 떨어진 ${nextBargain.playerName}(OVR ${nextBargain.ovr})의 몸값을 ${nextBargain.discountPct}%쯤 낮추려 합니다. ${winWhen} 이적시장을 지켜볼 만합니다.`;
        const [ch1, ch2, ch3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);
        newItems.push({
          id: `${genKey}-${topicKey}`,
          round,
          competition,
          category: 'transfer_spoiler',
          sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
          headline,
          body,
          priority: 94,
          topicKey,
          spoilerTag: `${winWhen} 할인 매물 예고`,
          visualMeta: {
            kind: 'transfer_war_hijack',
            playerName: nextBargain.playerName,
            playerOvr: nextBargain.ovr,
            playerPosition: nextBargain.position,
            leftLabel: nextBargain.clubName,
            rightLabel: `${userClubName}?`,
            leftColor: clubColorOf(nextBargain.clubName),
            rightColor: userClubPrimaryColor,
            badgeText: `시장가보다 -${nextBargain.discountPct}%`,
          },
          comments: [
            {
              author: ch1,
              text: `${nextBargain.playerName} ${nextBargain.discountPct}% 싸게 나오면 무조건 봐야지 ㅋㅋㅋ`,
              likes: 164 + (stableHash(`${genKey}-hb1`) % 95),
            },
            {
              author: ch2,
              text: `처음엔 기죽어서 올 텐데 OVR ${josa(nextBargain.ovr, '이라/라')}면 몇 경기 지나면 살아남`,
              likes: 112 + (stableHash(`${genKey}-hb2`) % 70),
            },
          ],
        });

        if (!existingPostKeys.has(topicKey)) {
          newPosts.unshift({
            id: `${genKey}-post-${topicKey}`,
            round,
            competition,
            boardTag: '이적루머',
            title: isUnhappy
              ? `${nextBargain.clubName} ${nextBargain.playerName} 못 뛴다고 뿔났다는데? ${winKo}에 싸게 나올 듯`
              : `${nextBargain.playerName} 요즘 폼 때문에 구단에서 싸게 넘긴다는 얘기 있음`,
            author: ch3,
            body: `기사 여러 개 떴더라. ${winWhen} 이적시장 열리면 ${nextBargain.clubName}에서 ${nextBargain.playerName} 싸게 내놓을 듯. 우리 팀도 돈 좀 아껴뒀다가 질러보면 안 되냐`,
            views: 4210 + (stableHash(`${genKey}-hbv`) % 2800),
            upvotes: 245 + (stableHash(`${genKey}-hbu`) % 160),
            downvotes: 11 + (stableHash(`${genKey}-hbd`) % 24),
            topicKey,
            comments: [
              {
                author: ch1,
                text: `싸게 나오는 데는 다 이유가 있는 법인데… 그래도 솔깃하네`,
                likes: 128 + (stableHash(`${genKey}-hbc1`) % 60),
              },
              {
                author: ch2,
                text: `${winWhenShort}에 진짜 나오면 고민 없이 간다`,
                likes: 88 + (stableHash(`${genKey}-hbc2`) % 45),
              },
            ],
          });
        }
      }

      // Big-club scout rumor for our team's ace (published 2~3 rounds before window)
      if (
        seededMegaOffer &&
        validSquad.some((p) => p.id === seededMegaOffer.targetPlayerId) &&
        round >= Math.max(1, targetWindowRound - 3) &&
        !existingTopicKeys.has(`hint-mega-${windowType}-${seededMegaOffer.targetPlayerId}`)
      ) {
        const topicKey = `hint-mega-${windowType}-${seededMegaOffer.targetPlayerId}`;
        const [mh1, mh2, mh3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);
        // v12.91.0: a player whose contract runs out this summer is bought at a discount, so no figure is promised
        const contractRunsOut =
          windowType === 'summer' && (expiringContractIds ?? []).includes(seededMegaOffer.targetPlayerId);
        newItems.push({
          id: `${genKey}-${topicKey}`,
          round,
          competition,
          category: 'transfer_spoiler',
          sourceLabel: leagueMedia[1] ?? '잉글리시 풋볼 위클리',
          headline: `${seededMegaOffer.buyingClubName} 스카우트가 ${userClubName} 경기장에… 목표는 ${seededMegaOffer.targetPlayerName}`,
          body: `${userClubName} 경기장에 ${seededMegaOffer.buyingClubName} 스카우트가 나타났습니다. 지켜본 선수는 ${seededMegaOffer.targetPlayerName}(OVR ${seededMegaOffer.targetOvr}). ${contractRunsOut ? `${winWhen} 이적시장에서 제안이 올 수 있습니다. 다만 계약이 1년도 안 남아 값은 깎일 수 있습니다.` : `${winWhen} 이적시장에서 시장가보다 ${seededMegaOffer.premiumPct}% 높은 제안이 올 수 있습니다.`}`,
          priority: 95,
          topicKey,
          spoilerTag: contractRunsOut ? `${winWhenShort} 영입 제안 예고` : `${winWhenShort} 거액 제안 예고`,
          visualMeta: {
            // nothing is signed yet: he still wears our shirt in the picture
            kind: 'transfer_war_hijack',
            playerName: seededMegaOffer.targetPlayerName,
            playerOvr: seededMegaOffer.targetOvr,
            playerPosition: seededMegaOffer.targetPosition,
            leftLabel: userClubName,
            rightLabel: seededMegaOffer.buyingClubName,
            leftColor: userClubPrimaryColor,
            rightColor: clubColorOf(seededMegaOffer.buyingClubName),
            badgeText: contractRunsOut ? '계약 만료 임박' : `시장가보다 +${seededMegaOffer.premiumPct}%`,
          },
          comments: [
            {
              author: mh1,
              text: contractRunsOut
                ? `와 ${seededMegaOffer.buyingClubName}에서 ${seededMegaOffer.targetPlayerName} 노리네;; 계약 얼마 안 남은 거 알고 오는 거지`
                : `와 ${seededMegaOffer.buyingClubName}에서 ${seededMegaOffer.targetPlayerName} 노리네;; 시장가보다 ${seededMegaOffer.premiumPct}% 더 준다면 솔직히 고민된다`,
              likes: 205 + (stableHash(`${genKey}-hm1`) % 110),
            },
            {
              author: mh2,
              text: `팔고 두 명 사 오자 vs 죽어도 안 된다, 오늘 게시판 이걸로 싸울 듯 ㅋㅋ`,
              likes: 141 + (stableHash(`${genKey}-hm2`) % 80),
            },
          ],
        });

        if (!existingPostKeys.has(topicKey)) {
          newPosts.unshift({
            id: `${genKey}-post-${topicKey}`,
            round,
            competition,
            boardTag: '이적루머',
            title: `${seededMegaOffer.buyingClubName} 스카우트가 우리 경기장에 왜 있냐 ㄷㄷ (${seededMegaOffer.targetPlayerName} 보러 온 듯)`,
            author: mh3,
            body: `중계 화면에 ${seededMegaOffer.buyingClubName} 사람들 잡힘. ${windowType === 'winter' ? `${targetWindowRound}R` : '여름 시장'} 열리면 ${contractRunsOut ? `${seededMegaOffer.targetPlayerName} 데리러` : `${seededMegaOffer.targetPlayerName}한테 큰돈 들고`} 온다는데 다들 팔 거임 지킬 거임?`,
            views: 5340 + (stableHash(`${genKey}-hmv`) % 3100),
            upvotes: 312 + (stableHash(`${genKey}-hmu`) % 190),
            downvotes: 14 + (stableHash(`${genKey}-hmd`) % 28),
            topicKey,
            comments: [
              {
                author: mh1,
                text: contractRunsOut
                  ? `재계약 안 할 거면 받을 수 있을 때 받는 게 맞긴 하지…`
                  : `시장가보다 ${seededMegaOffer.premiumPct}% 더 주면 솔직히 흔들리긴 하지…`,
                likes: 152 + (stableHash(`${genKey}-hmc1`) % 75),
              },
              {
                author: mh2,
                text: `누구 마음대로 우리 에이스를 데려가 ㅋㅋㅋ 절대 못 보냄`,
                likes: 118 + (stableHash(`${genKey}-hmc2`) % 60),
              },
            ],
          });
        }
      }
    }
  }

  // Academy Supernova Breakthrough News (current season in-season only; never offseason/prior season)
  const freshBreakthrough = academyGrowthEvents.find((ev) => {
    const evSeason = ev.season ?? ev.seasonNumber;
    const evPhase = ev.phase ?? (ev.checkpoint === 'offseason' ? 'offseason' : 'first_half');
    return (
      ev.isBreakthrough &&
      evSeason === seasonNumber &&
      (evPhase === 'first_half' || evPhase === 'second_half') &&
      !existingTopicKeys.has(`academy-bt-${ev.id}`)
    );
  });
  if (freshBreakthrough) {
    const topicKey = `academy-bt-${freshBreakthrough.id}`;
    const [bh1, bh2, bh3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);
    newItems.push({
      id: `${genKey}-${topicKey}`,
      round,
      competition,
      category: 'training',
      sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
      headline: `${userClubName} 유스 ${freshBreakthrough.playerName}, 유스 리그가 좁아졌다`,
      body: `유스 리그에서 적수가 없던 ${freshBreakthrough.playerName}(${freshBreakthrough.position}), OVR이 ${freshBreakthrough.oldOvr}에서 ${josa(freshBreakthrough.newOvr, '으로/로')} 올랐습니다. 이적료 없이 1군에 올릴 수 있습니다.`,
      priority: 96,
      topicKey,
      spoilerTag: `유스 급성장 · OVR +${freshBreakthrough.ovrDelta}`,
      visualMeta: {
        kind: 'wonderkid_rising',
        playerName: freshBreakthrough.playerName,
        playerOvr: freshBreakthrough.newOvr,
        ovrBefore: freshBreakthrough.oldOvr,
        playerPosition: freshBreakthrough.position,
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        badgeText: `유스 급성장 +${freshBreakthrough.ovrDelta}`,
      },
      comments: [
        {
          author: bh1,
          text: `유스에 묵혀뒀더니 혼자 컸네 ㅋㅋ 당장 1군 올려라`,
          likes: 224 + (stableHash(`${genKey}-ab1`) % 110),
        },
        {
          author: bh2,
          text: `우리 유스라 적응도 필요 없고 훈련도 더 잘 먹히잖아 대박`,
          likes: 162 + (stableHash(`${genKey}-ab2`) % 80),
        },
      ],
    });
    if (!existingPostKeys.has(topicKey)) {
      newPosts.unshift({
        id: `${genKey}-post-${topicKey}`,
        round,
        competition,
        boardTag: '개념글',
        title: `야 우리 유스에 괴물 하나 나왔다 ㄷㄷ ${freshBreakthrough.playerName} OVR +${freshBreakthrough.ovrDelta}`,
        author: bh3,
        body: `유스 리그 혼자 다 해먹고 OVR ${freshBreakthrough.oldOvr}에서 ${josa(freshBreakthrough.newOvr, '으로/로')} 올랐음 ㅋㅋ 공짜로 올릴 수 있는데 벤치부터라도 앉혀보자`,
        views: 4920 + (stableHash(`${genKey}-abv`) % 2600),
        upvotes: 342 + (stableHash(`${genKey}-abu`) % 180),
        downvotes: 6 + (stableHash(`${genKey}-abd`) % 14),
        topicKey,
        comments: [
          {
            author: bh1,
            text: `우리 유스 출신이 1군에서 골 넣는 거 보는 게 소원이다 ㅠㅠ`,
            likes: 175 + (stableHash(`${genKey}-abc1`) % 70),
          },
        ],
      });
    }
  }

  // Recent Market & Academy Action Cues (Youth Call-Up Debut / 6-Month Loan / Big Cash Sale)
  // v12.88 a released-FA cue becomes stale once someone signs him or his window expires; the
  // feed is rebuilt on load, so it kept coming back as a fresh 19R headline ("빠른 결단 필요")
  const isStaleMarketCue = (cue: RecentMarketNewsCue): boolean => {
    if (cue.kind !== 'fa_drama_released') return false;
    const ev = faDramaShockHints.find((e) => `fa-drama-rel-${e.id}` === cue.id || e.playerId === cue.playerId);
    if (!ev) return false;
    return ev.status !== 'released' || round > ev.expiresRound;
  };
  for (const cue of recentMarketNewsCues.filter((c) => !isStaleMarketCue(c)).slice(0, 3)) {
    const topicKey = `market-cue-${cue.id}`;
    if (existingTopicKeys.has(topicKey)) continue;
    const [ch1, ch2, ch3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);

    if (cue.kind === 'youth_callup') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'training',
        sourceLabel: leagueMedia[2] ?? '킥오프 리포트',
        headline: `유스 출신 ${cue.playerName}, ${userClubName} 1군에 올라왔다`,
        body: `${josa(userClubName, '이/가')} 유스 출신 ${cue.playerName}(${cue.position} · OVR ${cue.ovr})${josaOf(cue.playerName, '을/를')} 1군에 올렸습니다. 적응 기간 없이 바로 뛸 수 있고, 훈련장 집중 육성 효과도 30% 높습니다.`,
        priority: 88,
        topicKey,
        visualMeta: {
          kind: 'youth_debut_tunnel',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          leftColor: userClubPrimaryColor,
          badgeText: '1군 콜업',
        },
        comments: [
          {
            author: ch1,
            text: `${cue.playerName} 드디어 1군이다! 첫 경기 날짜만 기다린다`,
            likes: 138 + (stableHash(`${genKey}-yc1`) % 80),
          },
        ],
      });
      if (!existingPostKeys.has(topicKey)) {
        newPosts.unshift({
          id: `${genKey}-post-${topicKey}`,
          round,
          competition,
          boardTag: '개념글',
          title: `유스 출신 ${cue.playerName} 1군 올라온 거 봄?`,
          author: ch3,
          body: `이적료 0에 적응 기간도 없음.${seasonNumber < 3 ? ' 재계약 때 연봉도 안 올려도 됨.' : ''} 이런 애를 훈련장에 넣어서 키워야지`,
          views: 3120 + (stableHash(`${genKey}-ycv`) % 1800),
          upvotes: 194 + (stableHash(`${genKey}-ycu`) % 110),
          downvotes: 8,
          topicKey,
          comments: [{ author: ch2, text: `유스 때부터 봤는데 1군 등번호 단 거 보니까 괜히 울컥하네`, likes: 92 }],
        });
      }
    } else if (cue.kind === 'loan_in') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `${userClubName}, ${cue.playerName}(OVR ${cue.ovr}) 6개월 임대`,
        body: `${josa(userClubName, '이/가')} ${cue.clubName ?? '유럽 명문'}에서 ${josa(cue.playerName, '을/를')} 6개월 빌려 왔습니다. 임대료는 €${cue.feeM ?? 8}M입니다.`,
        priority: 89,
        topicKey,
        visualMeta: {
          kind: 'transfer_here_we_go',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? '유럽 명문',
          rightLabel: userClubName,
          leftColor: clubColorOf(cue.clubName),
          rightColor: userClubPrimaryColor,
          badgeText: `임대 €${cue.feeM ?? 8}M`,
        },
        comments: [
          {
            author: ch1,
            text: `€${cue.feeM ?? 8}M에 OVR ${cue.ovr}짜리를 반년 쓴다고? 이건 빌리는 게 맞지 ㅋㅋ`,
            likes: 152 + (stableHash(`${genKey}-ln1`) % 75),
          },
        ],
      });
    } else if (cue.kind === 'big_cash_sale') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[1] ?? '잉글리시 풋볼 위클리',
        headline: `[오피셜] ${cue.playerName}, €${cue.feeM ?? 45}M에 ${josa(cue.clubName ?? '유럽 빅클럽', '으로/로')}`,
        body: `${josa(userClubName, '이/가')} ${cue.clubName ?? '다른 구단'}에서 €${cue.feeM ?? 45}M을 받고 ${josa(cue.playerName, '을/를')} 보냈습니다. 그 돈으로 누구를 데려올지가 다음 관심사입니다.`,
        priority: 91,
        topicKey,
        visualMeta: {
          kind: 'commercial_deal',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          rightLabel: cue.clubName ?? '유럽 빅클럽',
          leftColor: userClubPrimaryColor,
          rightColor: clubColorOf(cue.clubName),
          badgeText: `€${cue.feeM ?? 45}M 매각`,
        },
        comments: [
          {
            author: ch1,
            text: `€${cue.feeM ?? 45}M이면 보낼 만했다… 근데 빈자리는 누가 메우냐 ㄷㄷ`,
            likes: 184 + (stableHash(`${genKey}-cs1`) % 90),
          },
        ],
      });
    } else if (cue.kind === 'youth_match_growth') {
      const prevOvr = cue.oldOvr ?? Math.max(70, cue.ovr - 1);
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'training',
        sourceLabel: leagueMedia[2] ?? '킥오프 리포트',
        headline: `뛸수록 큰다… 유스 출신 ${cue.playerName}, OVR ${josa(cue.ovr, '으로/로')}`,
        body: `${userClubName}에서 꾸준히 뛴 유스 출신 ${cue.playerName}(${cue.position}), OVR이 ${prevOvr}에서 ${josa(cue.ovr, '으로/로')} 올랐습니다. 경기에 나설수록 더 자랄 수 있습니다.`,
        priority: 90,
        topicKey,
        visualMeta: {
          kind: 'wonderkid_rising',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          ovrBefore: prevOvr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          leftColor: userClubPrimaryColor,
          badgeText: `실전 성장 OVR ${cue.ovr}`,
        },
        comments: [
          {
            author: ch1,
            text: `유스 애들 계속 뛰게 해주니까 진짜 크네 ㅋㅋㅋ 이 맛에 유스 쓰는 거지`,
            likes: 146 + (stableHash(`${genKey}-ymg1`) % 78),
          },
        ],
      });
    } else if (cue.kind === 'role_playstyle_unlock') {
      const styleLabel = cue.reason ?? '신규 플레이스타일';
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'training',
        sourceLabel: leagueMedia[0] ?? '택틱스 위클리',
        headline: `${cue.playerName}, 「${styleLabel}」 스타일을 익혔다`,
        body: `맡긴 역할을 꾸준히 해낸 ${josa(cue.playerName, '이/가')} 「${styleLabel}」 플레이스타일을 익혔습니다. 한 번 익힌 스타일은 사라지지 않습니다.`,
        priority: 94,
        topicKey,
        visualMeta: {
          kind: 'wonderkid_rising',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          leftColor: userClubPrimaryColor,
          badgeText: `${styleLabel} 습득`,
        },
        comments: [
          {
            author: ch1,
            text: `${cue.playerName} 요즘 플레이가 달라졌다 했더니 ${styleLabel} 익힌 거였네. 감독 눈 좋다`,
            likes: 192 + (stableHash(`${genKey}-rps1`) % 95),
          },
        ],
      });
    } else if (cue.kind === 'monthly_potm') {
      const isUserWinner = cue.clubName === userClubName;
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'media',
        sourceLabel: leagueMedia[0] ?? '리그 사무국',
        headline: isUserWinner
          ? `[이달의 선수] ${userClubName} ${cue.playerName}, 최근 6라운드 가장 빛났다`
          : `[이달의 선수] ${cue.clubName ?? '리그'}의 ${cue.playerName}`,
        body: isUserWinner
          ? `${cue.reason ? `${cue.reason}. ` : ''}${userClubName}의 ${josa(cue.playerName, '이/가')} 이달의 선수로 뽑혔습니다. 앞으로 3경기 동안 몸이 가볍습니다(OVR +1).`
          : `${cue.reason ? `${cue.reason}. ` : ''}이달의 선수 트로피는 ${josa(cue.playerName, '이/가')} 가져갔습니다.`,
        priority: isUserWinner ? 95 : 84,
        topicKey,
        visualMeta: {
          kind: 'awards_gala',
          playerName: cue.playerName,
          playerOvr: cue.ovr || undefined,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? userClubName,
          leftColor: clubColorOf(cue.clubName ?? userClubName),
          badgeText: isUserWinner ? '이달의 선수 · 3경기 OVR +1' : '이달의 선수',
        },
        comments: [
          {
            author: ch1,
            text: isUserWinner
              ? `${cue.playerName} 이번 달은 받을 만했지 ㅋㅋㅋ 안 주면 항의하러 가려고 했다`
              : `${cue.playerName} 최근 6경기 기록 보면 인정할 수밖에 없네`,
            likes: 175 + (stableHash(`${genKey}-potm1`) % 90),
          },
        ],
      });
    } else if (cue.kind === 'monthly_motm') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'media',
        sourceLabel: leagueMedia[1] ?? leagueMedia[0] ?? '리그 사무국',
        headline: `[이달의 감독] ${userClubName} ${formatManagerTitle(cue.playerName)}, 최근 6라운드 승점 1위`,
        body: `${cue.reason ? `${cue.reason}. ` : ''}${josa(formatManagerTitle(cue.playerName), '이/가')} 이달의 감독으로 뽑혔습니다. 수상 소식에 라커룸 분위기도 좋아졌습니다(팀 사기 +1).`,
        priority: 93,
        topicKey,
        visualMeta: {
          kind: 'awards_gala',
          leftLabel: userClubName,
          leftColor: userClubPrimaryColor,
          badgeText: '이달의 감독 · 사기 +1',
        },
        comments: [
          {
            author: ch1,
            text: `우리 감독님이 이달의 감독이라니 ㄷㄷ 액자로 걸어두자`,
            likes: 162 + (stableHash(`${genKey}-motm1`) % 82),
          },
        ],
      });
    } else if (cue.kind === 'big_match_spotlight') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'tactics',
        sourceLabel: leagueMedia[0] ?? '매치데이 포커스',
        headline: pick(
          [
            `[빅매치] ${userClubName}-${cue.clubName ?? '상대 팀'}, 모두가 지켜본 맞대결`,
            `빅매치 그 후… ${userClubName}-${cue.clubName ?? '상대 팀'}전이 남긴 장면`,
            `${userClubName}-${cue.clubName ?? '상대 팀'}, 시선은 이 선수에게 쏠렸다`,
          ],
          `${genKey}-${topicKey}-h`,
        ),
        body: cue.reason
          ? cue.reason.replace(/^[^\p{L}\p{N}]+/u, '')
          : `${josa(userClubName, '와/과')} ${cue.clubName ?? '상대 팀'}의 빅매치가 끝났습니다.`,
        priority: 90,
        topicKey,
        visualMeta: {
          kind: 'tactical_bigmatch',
          leftLabel: userClubName,
          rightLabel: cue.clubName ?? '상대 팀',
          leftColor: userClubPrimaryColor,
          rightColor: clubColorOf(cue.clubName),
          badgeText: '빅매치 리포트',
        },
        comments: [
          {
            author: ch1,
            text: `이런 경기 보려고 한 주 버틴다 ㅋㅋㅋ`,
            likes: 148 + (stableHash(`${genKey}-bms1`) % 74),
          },
        ],
      });
    } else if (cue.kind === 'fa_drama_released') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `[오피셜] ${cue.playerName}(OVR ${cue.ovr}), ${josa(cue.clubName ?? '유럽 빅클럽', '와/과')} 계약 해지… FA로 나왔다`,
        body: `${josa(cue.clubName ?? '유럽 빅클럽', '와/과')} ${josa(cue.playerName, '이/가')} 계약을 끝냈습니다. 이적료 없이 계약금 €${cue.feeM ?? 18}M이면 데려올 수 있지만, 처음엔 사기가 조금 낮습니다(-2). 다른 구단이 먼저 움직일 수도 있습니다.`,
        priority: 96,
        topicKey,
        spoilerTag: `이적료 €0 · 계약금 €${cue.feeM ?? 18}M`,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? '유럽 빅클럽',
          rightLabel: 'FA',
          leftColor: clubColorOf(cue.clubName),
          rightColor: NEUTRAL_CLUB_COLOR,
          badgeText: `계약 해지 · FA`,
        },
        comments: [
          {
            author: ch1,
            text: `진짜 풀렸네!! ${cue.playerName} OVR ${cue.ovr}인데 이적료가 0원이라고?`,
            likes: 238 + (stableHash(`${genKey}-fdr1`) % 115),
          },
        ],
      });
      if (!existingPostKeys.has(topicKey)) {
        newPosts.unshift({
          id: `${genKey}-post-${topicKey}`,
          round,
          competition,
          boardTag: '개념글',
          title: `[오피셜] ${cue.playerName}(OVR ${cue.ovr}) 결국 ${josa(cue.clubName ?? '빅클럽', '와/과')} 갈라섰다`,
          author: ch3,
          body: `며칠 전부터 말 나오더니 진짜 계약 해지함 ㄷㄷ 이적료 0원에 계약금 €${cue.feeM ?? 18}M이면 된다는데, 몇 라운드 안에 안 데려가면 다른 빅클럽이 채갈 듯`,
          views: 6420 + (stableHash(`${genKey}-fdrv`) % 3100),
          upvotes: 412 + (stableHash(`${genKey}-fdru`) % 200),
          downvotes: 9,
          topicKey,
          comments: [
            {
              author: ch2,
              text: `이럴 때 쓰라고 FA 영입 아껴둔 거 아니냐. 지금 바로 가자`,
              likes: 196 + (stableHash(`${genKey}-fdrc1`) % 85),
            },
          ],
        });
      }
    } else if (cue.kind === 'hijack_stolen') {
      const rivalName = cue.clubName ?? '유럽 빅클럽';
      const feeLabel = cue.feeM ? `€${cue.feeM}M` : '더 좋은 조건';
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition: 'league',
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `[속보] ${rivalName}, ${userClubName}의 ${cue.playerName} 영입 막판 하이재킹`,
        body: `${josa(userClubName, '이/가')} 합의를 눈앞에 뒀던 ${cue.playerName}(${cue.position} · OVR ${cue.ovr})${josaOf(cue.playerName, '을/를')} ${josa(rivalName, '이/가')} 데려갔습니다(${feeLabel}). ${cue.reason ?? '계약서에 이름을 쓰기 직전이었습니다.'}`,
        priority: 94,
        topicKey,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          rightLabel: rivalName,
          leftColor: userClubPrimaryColor,
          rightColor: clubColorOf(rivalName),
          badgeText: `영입 무산 · ${feeLabel}`,
        },
        comments: [
          {
            author: ch1,
            text: `아 ${cue.playerName} 거의 다 잡았는데 ${josa(rivalName, '이/가')} 막판에 돈 얹어서 채가네 ㅠㅠ`,
            likes: 218 + (stableHash(`${genKey}-hj1`) % 95),
          },
          {
            author: ch2,
            text: `무리해서 안 따라간 것도 용기다. 그 돈으로 다른 선수 보자`,
            likes: 142 + (stableHash(`${genKey}-hj2`) % 70),
          },
        ],
      });
      if (!existingPostKeys.has(topicKey)) {
        newPosts.unshift({
          id: `${genKey}-post-${topicKey}`,
          round,
          competition,
          boardTag: '이적루머',
          title: `[속보] ${cue.playerName} ${josa(rivalName, '으로/로')} 간다… 우리 다 잡은 거 아니었냐`,
          author: ch3,
          body: `거의 합의 직전까지 갔던 ${josa(cue.playerName, '을/를')} ${josa(rivalName, '이/가')} 가로채감(${feeLabel}). 유니폼 이름 새길 준비까지 했는데 허탈하네`,
          views: 5340 + (stableHash(`${genKey}-hjv`) % 2400),
          upvotes: 312 + (stableHash(`${genKey}-hju`) % 160),
          downvotes: 14,
          topicKey,
          comments: [
            {
              author: ch1,
              text: `언젠가 만나면 그때 갚아주자`,
              likes: 128 + (stableHash(`${genKey}-hjc1`) % 65),
            },
          ],
        });
      }
    }
  }

  // v12.5.0: Big-Club Locker-Room Fallout FA Pre-Announcement (2~3 rounds BEFORE actual FA release)
  if (competition === 'league' && faDramaShockHints.length > 0) {
    for (const ev of faDramaShockHints) {
      const inRumorWindow =
        round >= ev.rumorRound &&
        round < ev.releaseRound &&
        (ev.status === 'scheduled' || ev.status === 'rumored');
      if (!inRumorWindow) continue;
      const topicKey = `fa-drama-rumor-${ev.id}`;
      if (existingTopicKeys.has(topicKey)) continue;
      const [dh1, dh2, dh3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);
      const roundsLeft = Math.max(1, ev.releaseRound - round);

      newItems.push({
        id: `${genKey}-${topicKey}`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `[단독] ${ev.originClubName} ${ev.playerName}(OVR ${ev.ovr}), 감독과 충돌… 계약 해지 임박`,
        body: `${ev.originClubName}의 ${ev.playerName}(${ev.position} · OVR ${ev.ovr})${josaOf(ev.playerName, '이/가')} 감독과 크게 다투고 계약을 끝내기로 했습니다. ${roundsLeft}라운드쯤 뒤 FA로 나옵니다. 예상 계약금은 €${ev.signingBonusM}M입니다.`,
        priority: 97,
        topicKey,
        spoilerTag: `${ev.releaseRound}R FA 예고`,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: ev.playerName,
          playerOvr: ev.ovr,
          playerPosition: ev.position,
          leftLabel: ev.originClubName,
          rightLabel: 'FA 임박',
          leftColor: clubColorOf(ev.originClubName),
          rightColor: NEUTRAL_CLUB_COLOR,
          badgeText: `계약 해지 임박`,
        },
        comments: [
          {
            author: dh1,
            text: `와 ${ev.originClubName} 라커룸 난리 났네;; ${ev.playerName} 진짜 FA로 풀리냐? 계약금 모아놔야겠다`,
            likes: 274 + (stableHash(`${genKey}-fdrn1`) % 130),
          },
          {
            author: dh2,
            text: `${ev.releaseRound}R쯤 풀린다니까 €${ev.signingBonusM}M 딱 맞춰서 기다린다 ㅋㅋㅋ`,
            likes: 189 + (stableHash(`${genKey}-fdrn2`) % 95),
          },
        ],
      });

      if (!existingPostKeys.has(topicKey)) {
        newPosts.unshift({
          id: `${genKey}-post-${topicKey}`,
          round,
          competition,
          boardTag: '이적루머',
          title: `${ev.originClubName} ${ev.playerName}(OVR ${ev.ovr}) 감독이랑 대판 싸웠다는데? 계약 해지 간다고 함`,
          author: dh3,
          body: `기사 여러 군데서 떴음. ${roundsLeft}라운드 뒤(${ev.releaseRound}R)쯤 FA로 나온다는 얘기고 예상 계약금은 €${ev.signingBonusM}M 정도. FA 영입 횟수 남겨둔 사람이 승자다`,
          views: 6850 + (stableHash(`${genKey}-fdrnv`) % 3400),
          upvotes: 458 + (stableHash(`${genKey}-fdrnu`) % 220),
          downvotes: 11 + (stableHash(`${genKey}-fdrnd`) % 18),
          topicKey,
          comments: [
            {
              author: dh1,
              text: `이건 기다렸다가 무조건 데려와야지 ㅋㅋㅋ OVR ${ev.ovr} 주전급이 이적료 0원`,
              likes: 218 + (stableHash(`${genKey}-fdrnc1`) % 90),
            },
            {
              author: dh2,
              text: `FA 영입 횟수 벌써 다 쓴 사람 손… 나다 ㅠㅠ`,
              likes: 147 + (stableHash(`${genKey}-fdrnc2`) % 70),
            },
          ],
        });
      }
    }
  }

  // Sort this round's news by priority descending so the biggest story leads at the very top
  const uclRoundLabel = competition === 'ucl' && ucl ? formatUclNewsRoundLabel(ucl) : null;
  const withRoundLabel = <T extends SeasonNewsItem | CommunityBoardPost>(entry: T): T =>
    uclRoundLabel && entry.competition === 'ucl' ? { ...entry, roundLabel: uclRoundLabel } : entry;
  const sortedNewItems = newItems
    // a filler about another club's youngster must not push our own last European story off the top
    .filter((it) => !(satOutUclRound && it.id === `${genKey}-aiyouth`))
    .sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50))
    .slice(0, 4)
    .map(withRoundLabel);

  const mergedItems = [...sortedNewItems, ...existingItems].slice(0, MAX_STORED_NEWS_ITEMS);
  const mergedPosts = [...newPosts.slice(0, 3).map(withRoundLabel), ...existingPosts].slice(
    0,
    MAX_STORED_COMMUNITY_POSTS,
  );

  return {
    items: mergedItems,
    communityPosts: mergedPosts,
    lastGeneratedKey: genKey,
    publishedTransferNewsKeys: mergePublishedTransferNewsKeys(
      Array.from(publishedTransferNewsKeys),
      // Only consume events whose article actually made this round's final cut
      newlyPublishedTransferNewsKeys.filter((k) => sortedNewItems.some((it) => it.topicKey === k)),
    ),
    unreadCount: Math.min(9, (isLegacyFeed ? 0 : prevFeed?.unreadCount ?? 0) + sortedNewItems.length),
    usedTemplateIds: mergeUsedNewsTemplateIds(
      dynastyUsedTemplateIds,
      prevFeed?.usedTemplateIds,
      Array.from(recentPostTemplateIds),
      storyTracker.added,
    ),
  };
}

export interface GenerateSeasonEndNewsParams {
  prevFeed?: SeasonNewsFeedState;
  stage: 'league_end' | 'season_final';
  seasonNumber: number;
  leagueId: LeagueId;
  leagueKoreanName: string;
  userClubName: string;
  userClubPrimaryColor?: string;
  managerName: string;
  finalLeagueRank: number;
  leagueSize: number;
  leaguePoints: number;
  runnerUpGap?: number;
  leagueLosses: number;
  teamAvgOvr: number;
  cupName: string;
  cupWon: boolean;
  uclParticipated: boolean;
  uclWon: boolean;
  uclRunnerUp?: boolean;
  isTreble: boolean;
  isDouble: boolean;
  priorLeagueTitles?: number;
  priorUclTitles?: number;
  starters: (Player | null)[];
  bench: (Player | null)[];
  combinedStats: Record<string, PlayerSeasonStats>;
  thisSeasonAwakenedIds: string[];
  recentUserTrades?: TransferHistoryEntry[];
  ballonDorWinner?: { playerName: string; isUser: boolean; goals: number; assists: number; avgRating: number } | null;
  leagueMvp?: { playerName: string; isUser: boolean; goals: number; assists: number; avgRating: number } | null;
  /** v12.59.0 `shared`: level with others on the count (공동 수상); the user's co-winner comes first */
  topScorer?: { playerName: string; isUser: boolean; goals: number; shared?: boolean } | null;
  topAssister?: { playerName: string; isUser: boolean; assists: number; shared?: boolean } | null;
  bestDefender?: { playerName: string; isUser: boolean; cleanSheets: number; avgRating: number } | null;
  worldBestXiUserCount?: number;
  /** Relegation/struggling club buyout spoiler surfaced at season end for upcoming summer window */
  relegationBuyoutSpoiler?: {
    clubName: string;
    clubColor?: string;
    playerName: string;
    playerId?: string;
    playerOvr: number;
    playerPosition?: Position;
    buyoutFeeM: number;
  } | null;
}

/**
 * Generates Season-End (league finish & UCL final) media articles and fan community threads:
 * title/treble/underdog/heartbreak outcomes, Ballon d'Or & individual awards, awakenings,
 * signing verdicts, veteran farewells, relegation buyout previews, and the next Dynasty season.
 * Season 3 is the last one, so nothing here may promise "next season" without checking it.
 */
/**
 * When a story happened: league rounds, the league review (98), the Champions League steps after it, the season review.
 * v12.91.0: UCL steps restart at 1, so they used to sort below the league's round 38.
 */
export function newsTimeOrder(item: Pick<SeasonNewsItem, 'round' | 'competition'>): number {
  if (item.round >= 99) return 999;
  if (item.competition === 'ucl') return 100 + item.round;
  return item.round;
}

/**
 * v12.91.0: what the season really still holds for the user, so no post talks about a cup that is already lost
 * or a title that is out of reach.
 */
export function resolveNewsStakes(params: {
  season: Pick<SeasonState, 'cup' | 'ucl' | 'standings' | 'totalRounds'>;
  seasonSnapshots?: ReadonlyArray<Pick<DynastySeasonSnapshot, 'isLeagueChampion' | 'cupWon' | 'uclWon'>>;
}): { cupAlive: boolean; trebleAlive: boolean; hasTrophies: boolean } {
  const { season, seasonSnapshots = [] } = params;
  const { cup, ucl, standings, totalRounds } = season;
  const cupWon = Boolean(cup && cup.championTeamId === USER_CLUB_ID);
  const cupAlive = Boolean(
    cup && !cup.completed && !cup.userEliminatedAt && cup.participantIds.includes(USER_CLUB_ID),
  );
  const mine = standings.find((r) => r.teamId === USER_CLUB_ID);
  const best = standings.reduce((max, r) => (r.teamId === USER_CLUB_ID ? max : Math.max(max, r.points)), 0);
  const titleAlive = Boolean(
    mine &&
      (mine.played >= totalRounds
        ? standings[0]?.teamId === USER_CLUB_ID
        : mine.points + (totalRounds - mine.played) * 3 >= best),
  );
  const uclAlive = !ucl || (ucl.userParticipated !== false && !ucl.userEliminatedAt);
  return {
    cupAlive,
    trebleAlive: (cupWon || cupAlive) && titleAlive && uclAlive,
    hasTrophies: cupWon || seasonSnapshots.some((sn) => sn.isLeagueChampion || sn.cupWon || sn.uclWon),
  };
}

export function generateSeasonEndNewsFeed(
  params: GenerateSeasonEndNewsParams,
): SeasonNewsFeedState {
  const {
    prevFeed,
    stage,
    seasonNumber,
    leagueId,
    leagueKoreanName,
    userClubName,
    userClubPrimaryColor = '#10b981',
    managerName,
    finalLeagueRank,
    leagueSize,
    leaguePoints,
    runnerUpGap = 4,
    leagueLosses,
    teamAvgOvr,
    cupName,
    cupWon,
    uclParticipated,
    uclWon,
    uclRunnerUp = false,
    isTreble,
    isDouble,
    priorLeagueTitles = 0,
    priorUclTitles = 0,
    starters,
    bench,
    combinedStats,
    thisSeasonAwakenedIds,
    recentUserTrades = [],
    ballonDorWinner,
    leagueMvp,
    topScorer,
    topAssister,
    bestDefender,
    worldBestXiUserCount = 0,
    relegationBuyoutSpoiler = null,
  } = params;

  const genKey = `${NEWS_ENGINE_SCHEMA_VERSION}-s${seasonNumber}-end-${stage}`;
  if (prevFeed && prevFeed.lastGeneratedKey === genKey) {
    return prevFeed;
  }

  const outlet = pick(MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl, `${genKey}-outlet`);
  const outlet2 = pick(MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl, `${genKey}-outlet2`);
  const validSquad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const roundNum = stage === 'season_final' ? 99 : 98;
  const comp: 'league' | 'ucl' = stage === 'season_final' && uclParticipated ? 'ucl' : 'league';
  const isUnbeaten = finalLeagueRank === 1 && leagueLosses === 0;
  const isUnderdogMiracle = teamAvgOvr <= 81.5 && finalLeagueRank <= 4;
  const isNarrowTitle = finalLeagueRank === 1 && runnerUpGap <= 2;
  const isRelegationSurvival = finalLeagueRank >= leagueSize - 4 && finalLeagueRank <= leagueSize - 3;
  const managerTitle = formatManagerTitle(managerName);

  const endItems: SeasonNewsItem[] = [];
  const endPosts: CommunityBoardPost[] = [];

  const mkComments = (seed: string, lines: { text: string; isReply?: boolean }[]) => {
    const handles = pickDistinctHandles(seed, lines.length);
    return lines.map((l, idx) => ({
      author: handles[idx] ?? '해축팬',
      text: l.text,
      likes: Math.round((140 + (stableHash(`${seed}-lk-${idx}`) % 420)) * (idx === 0 ? 1.4 : 1)),
      ...(l.isReply ? { isReply: true } : {}),
    }));
  };

  const topUserPlayer = validSquad
    .map((p) => ({ p, st: combinedStats[p.id] }))
    .filter((x) => x.st && x.st.appearances >= 5)
    .sort((a, b) => (b.st!.avgRating - a.st!.avgRating) || (b.st!.goals + b.st!.assists - (a.st!.goals + a.st!.assists)))[0];

  // ── 1) LEAD OUTCOME ARTICLE + COMMUNITY HOT THREAD ──
  if (stage === 'season_final' && isTreble) {
    const headline = pick(
      [
        `${userClubName}, 트레블! ${josa(leagueKoreanName, '과/와')} ${cupName}, 유럽까지 모두 가졌다`,
        `${leagueKoreanName}·${cupName}·챔피언스리그… ${userClubName}, 세 개를 다 들었다`,
      ],
      `${genKey}-trb`,
    );
    endItems.push({
      id: `${genKey}-lead-treble`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 시즌 결산`,
      priority: 100,
      headline,
      body: `${josa(userClubName, '이/가')} ${leagueKoreanName}(승점 ${leaguePoints}점)·${cupName}·챔피언스리그를 한 시즌에 모두 우승했습니다. ${managerTitle}의 이름도 구단 역사에 남게 됐습니다.`,
      spoilerTag: `시즌 ${seasonNumber} 트레블 달성`,
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: '트레블',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        playerOvr: topUserPlayer?.p.ovr ?? 90,
        badgeText: '트레블 달성',
        isWin: true,
      },
      comments: mkComments(`${genKey}-trb-c`, [
        { text: `진짜 세 개를 다 드네 ㄷㄷ ${managerTitle} 종신 계약서 당장 가져와라` },
        { text: `동상 세울 자리부터 알아봐라 ㅋㅋ 경기장 앞에 빈자리 있더라` },
        { text: `ㄴ 이런 시즌을 또 볼 수 있을까 ㅠㅠ 오늘은 그냥 즐기자`, isReply: true },
        { text: `손자한테 얘기해 줄 거 생겼다. 아직 결혼도 안 했지만` },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-treble`,
      round: roundNum,
      competition: comp,
      boardTag: '개념글',
      title: `${userClubName} 트레블 ㅋㅋㅋㅋㅋ 이거 실화냐??`,
      author: pickDistinctHandles(`${genKey}-pt`, 1)[0],
      body: `리그 ${leaguePoints}점으로 우승하고 ${cupName} 먹고 빅이어까지 드는 걸 내 눈으로 보네. 시즌 초에 욕했던 거 다 취소한다. ${managerTitle} 사랑합니다`,
      views: 14200 + (stableHash(`${genKey}-v1`) % 6000),
      upvotes: 890 + (stableHash(`${genKey}-u1`) % 450),
      downvotes: 14,
      comments: mkComments(`${genKey}-pt-c`, [
        { text: `타팀 팬인데 이건 인정 안 할 수가 없다... 축하한다` },
        { text: `${topUserPlayer?.p.name ?? '주장'} 트로피 들고 웃는 거 보고 나도 울었다 진짜` },
        { text: `ㄴ 이 멤버 그대로 오래 보고 싶다 진짜`, isReply: true },
      ]),
    });
  } else if (stage === 'season_final' && uclWon) {
    endItems.push({
      id: `${genKey}-lead-ucl`,
      round: roundNum,
      competition: 'ucl',
      category: 'media',
      sourceLabel: `${outlet} · UCL 결산`,
      priority: 99,
      headline: isDouble
        ? `${userClubName}, 챔피언스리그까지 우승… 올 시즌 트로피만 두 개`
        : `유럽 챔피언은 ${userClubName}, 빅이어를 들었다`,
      body: `36팀이 시작한 챔피언스리그에서 마지막에 웃은 팀은 ${userClubName}입니다. ${managerTitle}의 이름도 우승 감독 명단에 올랐습니다.`,
      spoilerTag: isDouble ? '시즌 더블 · 챔피언스리그 우승' : '챔피언스리그 우승',
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: 'UCL 우승',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: 'UCL 우승',
        isWin: true,
      },
      comments: mkComments(`${genKey}-ucl-c`, [
        { text: `빅이어 드는 순간 소리 질러서 윗집에서 내려왔다 ㅋㅋㅋㅋ` },
        { text: finalLeagueRank === 1 ? `리그에 챔스까지… 올해는 욕할 게 하나도 없네` : `리그에서 속 썩인 거 오늘부로 다 잊었다` },
        {
          text: seasonNumber < 3 ? `ㄴ 우승 상금 들어오면 뭐부터 할지 벌써 고민되네` : `ㄴ 마지막 시즌을 이렇게 끝내네 ㅠㅠ`,
          isReply: true,
        },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-ucl`,
      round: roundNum,
      competition: 'ucl',
      boardTag: '속보',
      title: `챔스 우승했다!!! 빅이어 드는 거 보고도 안 믿긴다 ㄷㄷ`,
      author: pickDistinctHandles(`${genKey}-pu`, 1)[0],
      body: `토너먼트 내내 마음 졸였는데 끝내 들어 올렸다. ${managerTitle} 진짜 고맙습니다. 오늘 밤엔 하이라이트만 열 번 볼 거임`,
      views: 11200 + (stableHash(`${genKey}-v2`) % 4500),
      upvotes: 710 + (stableHash(`${genKey}-u2`) % 310),
      downvotes: 19,
      comments: mkComments(`${genKey}-pu-c`, [
        { text: `유럽 챔피언이 우리 팀이라니 아직도 안 믿긴다 ㅋㅋㅋ` },
        { text: `ㄴ 나 방금 자다 깨서 결과 다시 확인함`, isReply: true },
      ]),
    });
  } else if (finalLeagueRank === 1) {
    const titleTone = isUnbeaten
      ? `${userClubName}, 한 번도 지지 않고 ${leagueKoreanName} 우승`
      : isNarrowTitle
        ? runnerUpGap === 0
          ? `승점은 같았다… ${userClubName}, ${leagueKoreanName} 우승`
          : `승점 ${runnerUpGap}점 차… ${userClubName}, ${leagueKoreanName} 우승 경쟁에서 이겼다`
        : isUnderdogMiracle
          ? `평균 OVR ${teamAvgOvr.toFixed(1)}의 반란! ${userClubName}, ${leagueKoreanName} 우승`
          : `${userClubName}, 승점 ${leaguePoints}점으로 ${leagueKoreanName} 우승`;
    endItems.push({
      id: `${genKey}-lead-league`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 리그 결산`,
      priority: 98,
      headline: titleTone,
      body: `${managerTitle}의 ${josa(userClubName, '이/가')} ${leagueKoreanName} 1위(승점 ${leaguePoints}점)로 시즌을 마쳤습니다.${cupWon ? ` ${cupName}까지 우승해 국내 대회 두 개를 모두 가져갔습니다.` : ''}${uclRunnerUp ? ' 다만 챔피언스리그 결승 패배는 아쉬움으로 남았습니다.' : ''}`,
      spoilerTag: isUnbeaten ? '무패 우승' : isDouble ? '국내 더블' : `${leagueKoreanName} 우승`,
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: '1위',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: isUnbeaten ? '무패 우승' : '리그 우승',
        isWin: true,
      },
      comments: mkComments(`${genKey}-lg-c`, [
        {
          text: isUnbeaten
            ? `한 번을 안 졌다고?? 이 말 하려고 1년 기다렸다 ㅋㅋㅋ`
            : isNarrowTitle
              ? `마지막까지 피 말렸다 ㅋㅋ 심장 떨어질 뻔`
              : `시즌 내내 제일 꾸준한 팀이 우승했다. ${managerTitle} 고생하셨습니다`,
        },
        {
          text: uclRunnerUp
            ? `ㄴ 챔스 결승만 잡았으면 더 바랄 게 없었는데 아쉽다 ㅠㅠ`
            : `ㄴ 세리머니 보는데 괜히 내가 울컥함`,
          isReply: true,
        },
        {
          text: `트로피 든 사진 바탕화면으로 바꿨다 ㅋㅋ 당분간 이걸로 간다`,
        },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-league`,
      round: roundNum,
      competition: comp,
      boardTag: '개념글',
      title: isUnderdogMiracle
        ? `평균 OVR ${teamAvgOvr.toFixed(1)}짜리 팀으로 리그 우승한 거 실화냐?`
        : `${userClubName} 우승 결산! 올 시즌 최고의 순간 하나씩 적고 가라`,
      author: pickDistinctHandles(`${genKey}-pl`, 1)[0],
      body: isUnbeaten
        ? `한 시즌 내내 한 번도 안 졌다. 질 것 같은 경기도 있었는데 어떻게든 버티더라. 그게 제일 대단함`
        : `승점 ${leaguePoints}점으로 우승컵 들었다! 나는 우승 확정되고 선수들이 뒤엉켜 뛰던 장면. 다들 뭐였냐`,
      views: 8400 + (stableHash(`${genKey}-v3`) % 3800),
      upvotes: 520 + (stableHash(`${genKey}-u3`) % 280),
      downvotes: 16,
      comments: mkComments(`${genKey}-pl-c`, [
        { text: `시즌 초에 이 팀 안 된다고 한 사람들 어디 갔냐 ㅋㅋㅋ` },
        { text: `ㄴ 나다. 미안하다. 오늘만 같이 좋아하자`, isReply: true },
      ]),
    });
  } else if (finalLeagueRank === 2 || uclRunnerUp) {
    endItems.push({
      id: `${genKey}-lead-runnerup`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 시즌 결산`,
      priority: 95,
      headline: uclRunnerUp
        ? `${userClubName}, 챔피언스리그 결승서 패배… 빅이어까지 한 경기 모자랐다`
        : `${userClubName}, 승점 ${leaguePoints}점으로 ${leagueKoreanName} 2위`,
      body: uclRunnerUp
        ? `${josa(userClubName, '은/는')} 챔피언스리그를 준우승으로 마쳤습니다. 리그 성적은 ${finalLeagueRank}위(승점 ${leaguePoints}점). 원정 팬들은 시상식이 끝날 때까지 자리를 지켰습니다.`
        : `${josa(userClubName, '이/가')} 최종 2위로 시즌을 마쳤습니다. 우승 세리머니는 다른 팀의 몫이었지만 원정 팬들은 끝까지 남아 박수를 보냈습니다.`,
      spoilerTag: cupWon ? `${cupName} 우승 · ${uclRunnerUp ? 'UCL 준우승' : '리그 2위'}` : uclRunnerUp ? 'UCL 준우승' : '리그 준우승',
      visualMeta: {
        kind: 'crisis_press',
        leftLabel: userClubName,
        rightLabel: '준우승',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: uclRunnerUp ? 'UCL 준우승' : '리그 준우승',
        isLoss: true,
      },
      comments: mkComments(`${genKey}-ru-c`, [
        { text: uclRunnerUp ? `시상대 옆으로 지나가는 거 보는데 마음이 찢어지더라... 고생 많았다 ㅠㅠ` : `2위도 쉬운 거 아니다... 선수들 고생 많았다 ㅠㅠ` },
        { text: `준우승이면 할 만큼 했다. 그래도 분한 건 분한 거고` },
        { text: `ㄴ 며칠은 축구 기사 안 볼란다`, isReply: true },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-runnerup`,
      round: roundNum,
      competition: comp,
      boardTag: '경기후기',
      title: `준우승 진짜 아쉽다... 그래도 올 시즌 ${userClubName} 박수받을 만함`,
      author: pickDistinctHandles(`${genKey}-pru`, 1)[0],
      body: uclRunnerUp
        ? `챔스 결승까지 가서 졌다. 분하지만 결승 무대에 우리 팀 이름이 걸린 것만으로도 고마웠다. 이 멤버한테 돌 던질 사람은 없을 듯`
        : `승점 ${leaguePoints}점이면 잘 싸웠다. 우승 못 한 건 분하지만 이 멤버한테 돌 던질 사람은 없을 듯`,
      views: 6100 + (stableHash(`${genKey}-v4`) % 2400),
      upvotes: 310 + (stableHash(`${genKey}-u4`) % 160),
      downvotes: 22,
      comments: mkComments(`${genKey}-pru-c`, [
        { text: `ㄹㅇ 여기까지 온 게 어디냐` },
        { text: uclRunnerUp ? `ㄴ 그건 맞는데 오늘은 좀 울게 놔둬라` : `ㄴ 비긴 경기 몇 개만 잡았어도… 됐다 그만하자`, isReply: true },
      ]),
    });
  } else {
    const headline = isRelegationSurvival
      ? `${userClubName}, ${finalLeagueRank}위로 잔류… 강등권 바로 위에서 버텼다`
      : isUnderdogMiracle
        ? `아무도 예상 못 했다… ${userClubName}, ${leagueKoreanName} ${finalLeagueRank}위`
        : cupWon
          ? `리그는 ${finalLeagueRank}위, 그래도 ${userClubName} 손에 ${josa(cupName, '이/가')} 남았다`
          : `${userClubName}, 승점 ${leaguePoints}점 · ${finalLeagueRank}위로 ${leagueKoreanName} 마감`;
    endItems.push({
      id: `${genKey}-lead-other`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 시즌 총평`,
      priority: 94,
      headline,
      body: `${josa(userClubName, '이/가')} 승점 ${leaguePoints}점, 리그 ${josa(`${finalLeagueRank}위`, '으로/로')} 시즌을 마쳤습니다.${cupWon ? ` 대신 ${cupName} 우승컵을 들었습니다.` : isRelegationSurvival ? ' 마지막 휘슬이 울리자 선수들보다 팬들이 먼저 주저앉았습니다.' : isUnderdogMiracle ? ' 개막 전에 이 순위를 점친 사람은 거의 없었습니다.' : ' 라커룸 짐 정리는 조용히 끝났습니다.'}`,
      spoilerTag: cupWon ? `${cupName} 우승` : `리그 ${finalLeagueRank}위`,
      visualMeta: {
        kind: cupWon ? 'title_parade' : isUnderdogMiracle ? 'tactical_bigmatch' : 'crisis_press',
        leftLabel: userClubName,
        rightLabel: `${finalLeagueRank}위`,
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: cupWon ? `${cupName} 우승` : '시즌 결산',
      },
      comments: mkComments(`${genKey}-oth-c`, [
        {
          text: isRelegationSurvival
            ? `진짜 강등되는 줄 알고 심장 멎을 뻔;; 살았다 살았어 ㅠㅠ`
            : cupWon
              ? `트로피 하나 들었으면 실패한 시즌은 절대 아니다!`
              : isUnderdogMiracle
                ? `시즌 전에 이 순위 준다 했으면 절하고 받았다 ㅋㅋ`
                : `아쉬운 시즌이지만 어디가 약한지는 확실히 보였다`,
        },
        { text: `ㄴ 이래서 내가 이 팀을 못 끊는다…`, isReply: true },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-other`,
      round: roundNum,
      competition: comp,
      boardTag: '갈드컵',
      title: `${userClubName} ${finalLeagueRank}위로 시즌 끝. 솔직한 총평 남겨보자`,
      author: pickDistinctHandles(`${genKey}-po`, 1)[0],
      body: isUnderdogMiracle
        ? `승점 ${leaguePoints}점에 ${finalLeagueRank}위. 이 멤버로 여기까지 온 건 진짜 칭찬해야 됨. 다들 몇 점 주냐`
        : `승점 ${leaguePoints}점에 ${finalLeagueRank}위. 웃은 날도 있고 채널 돌린 날도 있었다. 다들 몇 점 주냐`,
      views: 5300 + (stableHash(`${genKey}-v5`) % 2200),
      upvotes: 245 + (stableHash(`${genKey}-u5`) % 140),
      downvotes: 38,
      comments: mkComments(`${genKey}-po-c`, [
        {
          text: isUnderdogMiracle
            ? `90점. 10점은 내 심장 값으로 뺀다`
            : cupWon
              ? `80점. 컵 들었으면 리그는 눈감아 준다`
              : isRelegationSurvival
                ? `살아남았으니까 50점. 더는 못 준다`
                : `솔직히 60점. 가운데서 자꾸 밀리는 거 보기 힘들었음`,
        },
        { text: `ㄴ 유스 애들 더 보고 싶었는데 시즌이 끝나버렸네`, isReply: true },
      ]),
    });
  }

  // ── 2) INDIVIDUAL AWARDS & BALLON D'OR REACTION ──
  if (stage === 'season_final' && ballonDorWinner?.isUser) {
    endItems.push({
      id: `${genKey}-award-ballon`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `골든볼 매거진 · 발롱도르 시상식`,
      priority: 97,
      headline: `${ballonDorWinner.playerName}, 발롱도르 수상… ${userClubName}에서 나왔다`,
      body: `${userClubName}의 ${josa(ballonDorWinner.playerName, '이/가')} 발롱도르를 받았습니다. 시즌 기록은 ${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움, 평균 평점 ${ballonDorWinner.avgRating.toFixed(2)}.${worldBestXiUserCount >= 3 ? ` 월드 베스트 11에도 ${userClubName} 선수 ${worldBestXiUserCount}명이 이름을 올렸습니다.` : ''}`,
      spoilerTag: worldBestXiUserCount > 0 ? `발롱도르 · 월드 베스트 11 ${worldBestXiUserCount}명` : '발롱도르 수상',
      visualMeta: {
        kind: 'awards_gala',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: ballonDorWinner.playerName,
        playerSeed: `bd-${ballonDorWinner.playerName}`,
        badgeText: '발롱도르 수상',
      },
      comments: mkComments(`${genKey}-bd-c`, [
        { text: `우리 팀에서 발롱도르가 나오다니 ㄷㄷ 이런 날이 오는구나` },
        { text: `${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움에 평점 ${josa(ballonDorWinner.avgRating.toFixed(2), '이라/라')}면 투표할 것도 없지` },
        { text: seasonNumber < 3 ? `ㄴ 근데 이제 연봉 얼마 부를지 무섭다 ㄷㄷ` : `ㄴ 이름 새긴 유니폼 산 내가 승자다`, isReply: true },
      ]),
    });
  } else if (leagueMvp?.isUser || topScorer?.isUser || topAssister?.isUser || bestDefender?.isUser) {
    const awardLines: string[] = [];
    if (leagueMvp?.isUser) awardLines.push(`리그 MVP ${leagueMvp.playerName}(평점 ${leagueMvp.avgRating.toFixed(2)})`);
    if (topScorer?.isUser) awardLines.push(`${topScorer.shared ? '공동 ' : ''}득점왕 ${topScorer.playerName}(${topScorer.goals}골)`);
    if (topAssister?.isUser) awardLines.push(`${topAssister.shared ? '공동 ' : ''}도움왕 ${topAssister.playerName}(${topAssister.assists}도움)`);
    if (bestDefender?.isUser) awardLines.push(`최우수 수비수 ${bestDefender.playerName}(무실점 ${bestDefender.cleanSheets}경기)`);

    const starName =
      leagueMvp?.isUser
        ? leagueMvp.playerName
        : topScorer?.isUser
          ? topScorer.playerName
          : bestDefender?.isUser
            ? bestDefender.playerName
            : topAssister!.playerName;

    endItems.push({
      id: `${genKey}-award-league`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet2} · 개인상 시상식`,
      priority: 92,
      headline:
        awardLines.length === 1
          ? `${starName}, ${leagueKoreanName} 시상식에서 이름 불렸다`
          : `${userClubName}, ${leagueKoreanName} 개인상 ${awardLines.length}개 가져갔다`,
      body: `${leagueKoreanName} 시상식 수상자 명단에 ${userClubName} 선수가 올랐습니다. ${awardLines.join(', ')}.`,
      spoilerTag: `개인상 ${awardLines.length}개`,
      visualMeta: {
        kind: 'awards_gala',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: starName,
        playerSeed: `aw-${starName}`,
        badgeText: '리그 시상식',
      },
      comments: mkComments(`${genKey}-aw-c`, [
        { text: `${starName} 상 받는 거 당연하다. 올 시즌 내내 봤잖아` },
        { text: `ㄴ 상은 선수가 받는데 왜 내가 뿌듯하냐 ㅋㅋ`, isReply: true },
      ]),
    });
  }

  // ── 2.5) RELEGATION / STRUGGLING CLUB BUYOUT PREVIEW FOR UPCOMING SUMMER WINDOW ──
  if (relegationBuyoutSpoiler && seasonNumber < 3) {
    const sp = relegationBuyoutSpoiler;
    endItems.push({
      id: `${genKey}-buyout-spoiler`,
      round: roundNum,
      competition: 'offseason',
      category: 'transfer_spoiler',
      sourceLabel: `이적시장 소식`,
      priority: 93,
      headline: `[여름 이적시장] ${sp.clubName}의 ${sp.playerName}, €${sp.buyoutFeeM}M이면 데려올 수 있다`,
      body: `${sp.clubName}의 부진으로 ${sp.playerName}(OVR ${sp.playerOvr})의 바이아웃 조항이 열립니다. €${sp.buyoutFeeM}M을 내면 구단 동의 없이 데려올 수 있습니다. 노리는 팀은 많습니다.`,
      spoilerTag: `여름 바이아웃 €${sp.buyoutFeeM}M`,
      visualMeta: {
        kind: 'summer_bosman',
        leftLabel: sp.clubName,
        rightLabel: `€${sp.buyoutFeeM}M`,
        leftColor: sp.clubColor ?? '#f59e0b',
        rightColor: userClubPrimaryColor,
        playerName: sp.playerName,
        playerSeed: sp.playerId ?? `buyout-${sp.playerName}`,
        playerOvr: sp.playerOvr,
        playerPosition: sp.playerPosition,
        statChip: `€${sp.buyoutFeeM}M`,
        badgeText: `바이아웃 €${sp.buyoutFeeM}M`,
      },
      comments: mkComments(`${genKey}-buy-c`, [
        { text: `와 ${sp.playerName}(OVR ${sp.playerOvr}) €${sp.buyoutFeeM}M이면 되는 거야?? 여름 열리자마자 가야지!!` },
        { text: `${sp.clubName} 팬들 속 쓰리겠다… 제일 잘하는 애를 이렇게 보내네` },
        { text: `ㄴ 다른 빅클럽도 다 달려들 거다. 재계약에 돈 다 쓰지 말고 남겨둬라`, isReply: true },
        { text: `이번 여름은 새벽마다 기사 확인하겠네 ㅋㅋ` },
      ]),
    });

    const buyoutTpl = pick(BOSMAN_BUYOUT_TEMPLATES, `${genKey}-buy-post`);
    endPosts.push(
      instantiateCommunityPost({
        template: buyoutTpl,
        ctx: {
          club: userClubName,
          opp: sp.clubName,
          score: '0 - 0',
          rank: finalLeagueRank,
          points: leaguePoints,
          round: roundNum,
          // the season is over, so there is no match, form or tactic to speak of here: only the player and the fee
          mom: '',
          momRating: '',
          formation: '',
          tacticName: '',
          player: sp.playerName,
          playerOvr: sp.playerOvr,
          playerAge: 0,
          playerRating: '',
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          otherClub: sp.clubName,
          otherRank: 0,
          otherPlayer: sp.playerName,
          otherGoals: 0,
          ovrBefore: sp.playerOvr,
          ovrGain: 0,
          remAdapt: 0,
          streak: 0,
          feeM: sp.buyoutFeeM,
        },
        id: `${genKey}-post-buyout`,
        round: roundNum,
        competition: 'offseason',
        topicKey: `buyout-${sp.playerName}`,
        seed: `${genKey}-post-buyout`,
      }),
    );
  }

  // ── 3) THIS-SEASON AWAKENING & TRANSFER VERDICT COMMUNITY POST ──
  const stillHereTrades = recentUserTrades.filter((t) => validSquad.some((p) => p.id === t.inPlayer.id));
  const awakenedThisSeason = validSquad
    .filter((p) => p.awakening && thisSeasonAwakenedIds.includes(p.id))
    .sort((a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0));

  if (awakenedThisSeason.length > 0) {
    const hero = awakenedThisSeason[0];
    const awk = hero.awakening!;
    const afterOvr = awk.originalOvr + awk.ovrGain;
    endPosts.push({
      id: `${genKey}-post-awakening`,
      round: roundNum,
      competition: comp,
      boardTag: '개념글',
      title: `올 시즌 제일 많이 큰 선수: ${hero.name} (OVR ${awk.originalOvr} → ${afterOvr})`,
      author: pickDistinctHandles(`${genKey}-pawk`, 1)[0],
      body: `시즌 초엔 평범했는데 ${josa(managerTitle, '이/가')} 계속 쓰더니 OVR ${afterOvr}까지 컸음 ㅋㅋㅋ${seasonNumber < 3 ? ' 직접 키운 선수라 재계약도 30% 싸다니 효자네' : ' 이런 게 진짜 축구 보는 재미지'}`,
      views: 7400 + (stableHash(`${genKey}-va`) % 2800),
      upvotes: 480 + (stableHash(`${genKey}-ua`) % 210),
      downvotes: 9,
      comments: mkComments(`${genKey}-pawk-c`, [
        { text: `안 풀릴 때 꾸준히 써준 게 컸다 ㅋㅋㅋ` },
        { text: `ㄴ 제2의 ${hero.name}도 우리 훈련장에서 나왔으면`, isReply: true },
      ]),
    });
  } else if (stillHereTrades.length > 0) {
    const latestTrade = stillHereTrades[stillHereTrades.length - 1];
    const inSt = combinedStats[latestTrade.inPlayer.id];
    const isHit = inSt && inSt.appearances >= 5 && (inSt.avgRating >= 7.1 || inSt.goals + inSt.assists >= 6);
    endPosts.push({
      id: `${genKey}-post-transfer-verdict`,
      round: roundNum,
      competition: comp,
      boardTag: isHit ? '개념글' : '갈드컵',
      title: isHit
        ? `${latestTrade.inPlayer.name} 데려온 거 올 시즌 제일 잘한 일 인정?`
        : `솔직히 ${latestTrade.inPlayer.name} 영입은 좀 아쉬웠지 않냐?`,
      author: pickDistinctHandles(`${genKey}-ptv`, 1)[0],
      body: isHit
        ? `시즌 중에 와서 평점 ${inSt?.avgRating.toFixed(2)} 찍고 팀 분위기까지 바꿨음. ${latestTrade.outPlayer.name} 보낼 때 욕했던 사람인데 지금은 할 말 없다`
        : `${inSt ? `${inSt.appearances}경기 ${inSt.goals}골 ${inSt.assists}도움(평점 ${inSt.avgRating.toFixed(2)}).` : '뛰는 걸 거의 못 봤다.'} 기대했던 것보단 밋밋했음. 적응할 시간이 모자랐나?`,
      views: 5800 + (stableHash(`${genKey}-vt`) % 2100),
      upvotes: isHit ? 390 : 210,
      downvotes: isHit ? 14 : 52,
      comments: mkComments(`${genKey}-ptv-c`, [
        { text: isHit ? `ㄹㅇ 이 정도면 싸게 데려온 거다` : `적응하느라 꼬인 거지 실력이 없는 선수는 아님` },
        { text: `ㄴ 이적은 원래 시즌 끝나고 채점하는 거다 ㅋㅋ`, isReply: true },
      ]),
    });
  }

  // ── 4) VETERAN FAREWELL OR NEXT-SEASON DYNASTY EXPECTATIONS ──
  const retiringVet = validSquad.find((p) => !p.isLegend && (p.isRetiringThisSeason || getPlayerAge(p) >= 35));
  if (retiringVet && stage === 'season_final') {
    endItems.push({
      id: `${genKey}-vet-farewell`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 베테랑 이야기`,
      priority: 89,
      headline: retiringVet.isRetiringThisSeason
        ? `${retiringVet.name}(${getPlayerAge(retiringVet)}세), 마지막 시즌을 마쳤다`
        : `${retiringVet.name}(${getPlayerAge(retiringVet)}세), 시즌을 마쳤다… 은퇴 여부는 아직`,
      body: retiringVet.isRetiringThisSeason
        ? `${josa(retiringVet.name, '이/가')} ${userClubName}에서 현역 마지막 시즌을 마쳤습니다. 동료들은 라커룸 문 앞에 두 줄로 서서 박수를 보냈습니다.`
        : `${userClubName}의 베테랑 ${josa(retiringVet.name, '이/가')} 시즌을 마쳤습니다. 팬들은 경기장을 떠나는 그의 이름을 오래 불렀습니다. 거취는 아직 정해지지 않았습니다.`,
      spoilerTag: retiringVet.isRetiringThisSeason ? '현역 은퇴' : '베테랑 거취 미정',
      visualMeta: {
        kind: 'veteran_farewell',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: retiringVet.name,
        playerSeed: retiringVet.id,
        playerAge: getPlayerAge(retiringVet),
        badgeText: `${getPlayerAge(retiringVet)}세 베테랑`,
      },
      comments: mkComments(`${genKey}-vet-c`, [
        { text: `그 나이에 끝까지 뛰어준 ${retiringVet.name} 진짜 존경한다 ㅠㅠ` },
        { text: `ㄴ 유니폼 장롱에 넣지 말고 액자에 넣어야겠다`, isReply: true },
      ]),
    });
  } else if (stage === 'season_final' && seasonNumber < 3) {
    const totalL = priorLeagueTitles + (finalLeagueRank === 1 ? 1 : 0);
    const totalU = priorUclTitles + (uclWon ? 1 : 0);
    const nextNum = seasonNumber + 1;
    const hypeTitle =
      seasonNumber === 2 && (totalL === 2 || totalU === 2)
        ? `2년 연속 우승한 ${userClubName}, 남은 건 3년 연속… 시즌 3이 마지막이다`
        : finalLeagueRank === 1 || uclWon
          ? `챔피언 ${userClubName}의 시즌 ${nextNum}, 이번엔 지키는 쪽이다`
          : totalL >= 1 || totalU >= 1
            ? `놓친 트로피를 되찾으러, ${userClubName}의 시즌 ${nextNum}`
            : `${userClubName}, 시즌 ${nextNum} 준비 시작… ${managerTitle}의 여름이 바빠진다`;
    endItems.push({
      id: `${genKey}-dynasty-preview`,
      round: roundNum,
      competition: 'offseason',
      category: 'media',
      sourceLabel: `${outlet2} · 여름 전망`,
      priority: 88,
      headline: hypeTitle,
      body: `${userClubName}의 시즌 ${nextNum} 준비가 시작됩니다. 먼저 재계약을 정리하고, 그다음이 유스 콜업과 여름 영입입니다.`,
      spoilerTag: `시즌 ${nextNum}/3 준비`,
      visualMeta: {
        kind: 'wonderkid_rising',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: `${genKey}-dyn`,
        badgeText: `시즌 ${nextNum} 준비`,
      },
      comments: mkComments(`${genKey}-dyn-c`, [
        {
          text:
            seasonNumber === 2 && (totalL === 2 || totalU === 2)
              ? `두 번 연속 했는데 세 번을 못 하겠냐 ㅋㅋ 마지막 시즌 가보자`
              : `재계약에 돈 다 쓰지 말고 좀 남겨라. 여름에 누구 하나는 데려와야지`,
        },
        { text: `ㄴ 유스에서 괴물 하나만 나와라 제발`, isReply: true },
      ]),
    });
  }

  const existingItems = prevFeed?.items ?? [];
  const existingPosts = prevFeed?.communityPosts ?? [];

  const sortedEndItems = [...endItems].sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50));
  const mergedItems = [...sortedEndItems, ...existingItems].slice(0, MAX_STORED_NEWS_ITEMS + 4);
  const mergedPosts = [...endPosts, ...existingPosts].slice(0, MAX_STORED_COMMUNITY_POSTS + 4);

  return {
    items: mergedItems,
    communityPosts: mergedPosts,
    lastGeneratedKey: genKey,
    unreadCount: Math.min(9, (prevFeed?.unreadCount ?? 0) + sortedEndItems.length),
    usedTemplateIds: prevFeed?.usedTemplateIds,
    publishedTransferNewsKeys: prevFeed?.publishedTransferNewsKeys,
  };
}
