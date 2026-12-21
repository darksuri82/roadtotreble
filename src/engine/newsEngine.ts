import {
  ADAPTING_FLOP_TEMPLATES,
  BIG_WIN_TEMPLATES,
  BOSMAN_BUYOUT_TEMPLATES,
  COMMERCIAL_EVENT_TEMPLATES,
  COMMUNITY_HANDLES,
  DRAMATIC_COMEBACK_TEMPLATES,
  FA_CONTRACT_DRAMA_TEMPLATES,
  GOLDEN_RACE_TEMPLATES,
  josa,
  LOSS_TEMPLATES,
  NORMAL_MATCH_TEMPLATES,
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
  YOUTH_DEBUT_TEMPLATES,
  type CommunityPostTemplate,
  type CommunityTemplateContext,
} from '../data/newsTemplates';
import { isAwakeningRecordFromSeason } from './awakeningEngine';
import { isRivalClub, isWorthyRivalBetrayal } from './offseasonEngine';
import type {
  AiOffseasonTransferLog,
  CommercialNewsCue,
  CommunityBoardPost,
  DepartedCorePlayerRecord,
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

function pickUnusedTemplate(
  pool: readonly CommunityPostTemplate[],
  usedIds: Set<string>,
  seed: string,
  ctx?: CommunityTemplateContext,
): CommunityPostTemplate {
  // v12.66: a template written for a win or a home game is only offered when that is what happened
  const fitting = ctx ? pool.filter((t) => !t.fits || t.fits(ctx)) : pool;
  const usable = fitting.length > 0 ? fitting : pool;
  const fresh = usable.filter((t) => !usedIds.has(t.id));
  const candidates = fresh.length > 0 ? fresh : usable;
  return pick(candidates, seed);
}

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
  const countPlayedLegs = (ties: readonly UclKnockoutTie[] | undefined): number => {
    if (!ties || ties.length === 0) return 0;
    const anyLeg1 = ties.some((t) => Boolean(t.leg1));
    const anyLeg2 = ties.some((t) => Boolean(t.leg2));
    return (anyLeg1 ? 1 : 0) + (anyLeg2 ? 1 : 0);
  };
  const poSteps = countPlayedLegs(ucl.ties?.playoff);
  const r16Steps = countPlayedLegs(ucl.ties?.r16);
  const qfSteps = countPlayedLegs(ucl.ties?.qf);
  const sfSteps = countPlayedLegs(ucl.ties?.sf);
  const finalTie = ucl.ties?.final?.[0];
  if (ucl.completed || finalTie?.leg1) {
    return 18;
  }
  if (ucl.stage === 'final' && finalTie) {
    return 17;
  }
  const koSum = poSteps + r16Steps + qfSteps + sfSteps;
  const stageFloor =
    ucl.stage === 'sf'
      ? 14
      : ucl.stage === 'qf'
        ? 12
        : ucl.stage === 'r16'
          ? 10
          : 8;
  return Math.max(lp, stageFloor + Math.min(2, koSum), 8 + koSum);
}

/**
 * Generates varied, non-repetitive illustrated sports news articles (with pixel-art footballers,
 * transfer arrows, match scoreboards, training auras, veteran farewells) and a dedicated
 * FMKorea / DC Football Gallery community board with strict multi-round topic/template cooldowns.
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
  const tacName = TACTICS[activeTactic]?.name ?? activeTactic;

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

  const momPlayerObj =
    (lastUserMatch &&
      validSquad.find((p) => p.name === lastUserMatch.momPlayerName)) ||
    validSquad[0];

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

  const baseCtx: CommunityTemplateContext = {
    club: userClubName,
    opp: oppName,
    score: scoreText,
    rank: userRank,
    points: userPoints,
    round,
    mom: lastUserMatch?.momPlayerName ?? momPlayerObj?.name ?? '에이스',
    momRating: (lastUserMatch?.momRating ?? 7.8).toFixed(1),
    formation,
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
    nextWinRound: nextWinRound ?? 19,
    streak: Math.max(3, exposure.consecutiveExactStreak),
    ...(lastUserMatch
      ? {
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

    const legacyBits: string[] = [];
    if (rec.wasYouthGraduate) legacyBits.push(`${userClubName} 성골 유스 출신`);
    if (rec.wasAwakenedByUser) legacyBits.push(`직접 각성시켜 키워낸 에이스`);
    if (rec.goals >= 10) legacyBits.push(`우리 팀에서 ${rec.goals}골 ${rec.assists}도움을 터뜨린 핵심 공격수`);
    else if (rec.cleanSheets >= 8) legacyBits.push(`우리 팀 골문을 지키며 클린시트 ${rec.cleanSheets}회를 기록한 주축`);
    else if (rec.appearances >= 12) legacyBits.push(`우리 팀에서 ${rec.appearances}경기를 뛴 주전 멤버`);
    if (rec.wonTrophyWithUser) legacyBits.push(`우승 트로피를 함께 들어 올린 주역`);
    const formerSummary =
      legacyBits.length > 0
        ? legacyBits.slice(0, 2).join(' · ')
        : `${userClubName} 유니폼을 입고 활약했던 핵심 전력`;

    const moveLabel =
      unseenBetrayal.transferKind === 'fa_departure'
        ? 'FA 자유계약 직행'
        : unseenBetrayal.transferKind === 'direct_sale'
          ? `€${unseenBetrayal.feeM}M 대형 이적`
          : unseenBetrayal.transferKind === 'trade'
            ? '충격 맞트레이드 합류'
            : `타 구단 경유 끝 €${unseenBetrayal.feeM}M 라이벌행`;

    const bVariant = stableHash(`${genKey}-${unseenBetrayal.playerId}-bv`) % 5;
    const pName = unseenBetrayal.playerName;
    const destName = unseenBetrayal.toClubName;
    const headlinePool = [
      `⚡ [충격 이적] ${userClubName} 핵심 ${pName}(OVR ${unseenBetrayal.ovr}), 라이벌 ${destName} 전격 입단!`,
      `⚡ [금단의 이적] 옛 주축 ${pName}(OVR ${unseenBetrayal.ovr}), 우승 경쟁팀 ${destName} 유니폼 입다`,
      `⚡ [현지 속보] ${pName}(OVR ${unseenBetrayal.ovr})의 선택은 하필 ${destName}… ${userClubName} 팬덤 들썩`,
      `⚡ [라이벌행 확정] ${josa(userClubName, '을/를')} 떠난 ${pName}(OVR ${unseenBetrayal.ovr}), ${destName} 합류로 칼날 겨눈다`,
      `⚡ [오피셜] ${destName}, ${userClubName} 출신 간판 ${pName}(OVR ${unseenBetrayal.ovr}) 전격 영입`,
    ];
    const bodyPool = [
      `${formerSummary}이었던 ${josa(pName, '이/가')} 끝내 우승 경쟁 구단 ${destName}의 유니폼을 입었습니다(${moveLabel}). ${userClubName} 서포터들은 배신감과 충격에 휩싸였고, 다가오는 맞대결에서 뜨거운 야유와 설욕전이 예고됩니다.`,
      `${userClubName}에서 핵심 역할을 맡았던 ${pName}(${formerSummary})의 다음 행선지가 하필 라이벌 ${josa(destName, '으로/로')} 확정됐습니다(${moveLabel}). 현지 언론은 "올 시즌 가장 뜨거운 재회 매치가 완성됐다"고 대서특필했습니다.`,
      `${formerSummary} ${josa(pName, '이/가')} ${moveLabel} 형식으로 ${destName}에 합류했습니다. ${userClubName}의 전술과 약점을 누구보다 잘 아는 선수가 경쟁 구단에 가세한 만큼, 향후 빅매치의 최대 변수로 떠올랐습니다.`,
      `금단의 경계를 넘었습니다. ${userClubName} 시절 ${josa(formerSummary, '으로/로')} 사랑받던 ${josa(pName, '이/가')} ${destName}의 엠블럼에 입을 맞췄습니다(${moveLabel}). 홈 팬들은 다음 맞대결에서 확실한 응징을 요구하고 있습니다.`,
      `${josa(destName, '이/가')} ${userClubName} 출신 간판 ${josa(pName, '을/를')} 품었습니다(${moveLabel}). ${formerSummary}였던 그가 적으로 돌아오면서, 양 구단의 자존심 싸움에 기름이 부어졌습니다.`,
    ];
    const c1Pool = [
      `우리 팀에서 키워놨더니 하필 ${josa(destName, '으로/로')} 가냐 ㅋㅋㅋㅋ 역대급 배신자 등극`,
      `갈 팀이 그렇게 없었냐… 다른 리그면 몰라도 ${josa(destName, '은/는')} 선 넘었지`,
      `솔직히 이적할 수는 있는데 ${destName} 유니폼 입고 웃는 사진 보니까 속이 뒤집어지네`,
      `${pName} 응원하려고 했는데 행선지 보고 바로 마음 접었다`,
    ];
    const c2Pool = [
      `다음 맞대결 야유 예약 완료!! 경기 내내 전담 마크 걸어서 공도 못 잡게 해라`,
      `홈으로 돌아오는 날 관중석 데시벨 역대 최고 찍겠다 ㄹㅇ`,
      `우리 전술 다 알고 갔을 텐데 감독님이 오히려 역이용해서 참교육해 주길`,
      `친정팀 상대로 세리머니만 해봐라 진짜 가만 안 둔다`,
    ];
    const c4Pool = [
      `${destName} 팬인데 ${pName} 잘 쓰겠습니다~ 친정팀 상대로 결승골 넣으면 꿀잼일 듯 ㅋ`,
      `${destName} 입장에서는 우승 조각 완벽하게 채웠네 ㅋㅋ 고맙습니다`,
      `우리 팀(${destName})에 딱 필요했던 포지션인데 이걸 내주네 ㄷㄷ`,
      `${destName} 팬덤 축제 분위기임ㅋㅋ 다음 맞대결 기대한다`,
    ];
    const c5Pool = [
      `ㄴ 어그로 컷. 우리가 우승컵 들고 ${pName} 이적 후회하게 만들어주자`,
      `ㄴ ㅋ 어차피 맞대결에서 3-0으로 눌러버리면 그만임`,
      `ㄴ 데려가서 잘 써라~ 우리는 더 젊은 에이스로 왕조 세운다`,
      `ㄴ 다음 라운드에서 바로 실력으로 증명해 줄게 딱 기다려`,
    ];

    newItems.push({
      id: `${genKey}-rival-betrayal-${unseenBetrayal.playerId}`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '타블로이드 긴급 속보 · 라이벌 이적',
      priority: 112,
      topicKey,
      headline: headlinePool[bVariant],
      body: bodyPool[bVariant],
      spoilerTag: `⚡ 라이벌 이적 · ${destName} 합류 (${moveLabel})`,
      visualMeta: {
        kind: 'rival_betrayal',
        leftLabel: userClubName,
        rightLabel: destName,
        leftColor: userClubPrimaryColor,
        rightColor: unseenBetrayal.toClubPrimaryColor ?? '#ef4444',
        playerName: pName,
        playerSeed: unseenBetrayal.playerId,
        playerOvr: unseenBetrayal.ovr,
        playerPosition: unseenBetrayal.position,
        badgeText: '⚡ SHOCK RIVAL MOVE',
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
          text: `ㄴ ${rec.wasAwakenedByUser ? '직접 각성까지 시켜줬는데 은혜를 원수로 갚네 ㄹㅇ' : rec.wasYouthGraduate ? '유스부터 키운 성골이 라이벌로 가는 게 제일 아프다…' : '등번호 마킹한 유니폼 바로 서랍 깊숙이 봉인했다 ㅠㅠ'}`,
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
      const tpl = pickUnusedTemplate(
        RIVAL_BETRAYAL_TEMPLATES,
        recentPostTemplateIds,
        `${genKey}-pbet`,
      );
      recentPostTemplateIds.add(tpl.id);
      newPosts.push(
        instantiateCommunityPost({
          template: tpl,
          ctx: {
            ...baseCtx,
            player: unseenBetrayal.playerName,
            playerOvr: unseenBetrayal.ovr,
            otherClub: unseenBetrayal.toClubName,
            formerSummary,
          },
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
    const fromClub = starIn.club || 'FA';
    const topicKey = `user-trade-${starIn.id}`;
    if (!recentNewsTopicKeys.has(topicKey)) {
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-utrade`, 4);
      newItems.push({
        id: `${genKey}-big-user-transfer`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: `이적 전문 기자 · Here We Go`,
        priority: starIn.ovr >= 85 ? 100 : 90,
        topicKey,
        headline: `[Here We Go] ${fromClub} ➔ ${userClubName} · ${starIn.name}(OVR ${starIn.ovr}) 전격 합류에 리그 판도 들썩`,
        body: `${josa(userClubName, '이/가')} ${fromClub}에서 ${josa(starIn.name, '을/를')} 품으며 스쿼드 체급을 한 단계 끌어올렸습니다. 현지 전문가들은 "적응기만 무사히 넘기면 우승 레이스의 결정적 게임체인저"라고 평가했습니다.`,
        spoilerTag: `${fromClub} ➔ ${userClubName} · OVR ${starIn.ovr} 빅딜`,
        visualMeta: {
          kind: 'transfer_here_we_go',
          leftLabel: fromClub,
          rightLabel: userClubName,
          leftColor: '#38bdf8',
          rightColor: userClubPrimaryColor,
          playerName: starIn.name,
          playerSeed: starIn.id,
          playerOvr: starIn.ovr,
          playerPosition: starIn.position,
          badgeText: 'HERE WE GO · OFFICIAL',
        },
        comments: [
          {
            author: h1,
            text: `아니 ${josa(starIn.name, '을/를')} 진짜 데려오네 ㅋㅋ 프런트 협상력 미쳤다 ㄹㅇ`,
            likes: 284 + (stableHash(`${genKey}-utl1`) % 190),
          },
          {
            author: h2,
            text: `${fromClub} 팬들 지금 뒷목 잡고 쓰러졌을 듯 ㅋㅋㅋㅋㅋ`,
            likes: 162 + (stableHash(`${genKey}-utl2`) % 130),
          },
          {
            author: h3,
            text: `ㄴ 적응기만 무사히 넘기면 리그 씹어먹는다. 우승컵 닦아놔라`,
            likes: 98 + (stableHash(`${genKey}-utl3`) % 90),
            isReply: true,
          },
          {
            author: h4,
            text: `오버페이 아니냐는 말도 있는데 스탯이랑 포지션 궁합 보면 무조건 이득 딜임`,
            likes: 81 + (stableHash(`${genKey}-utl4`) % 65),
          },
        ],
      });
    }

    const postTopic = `post-utrade-${starIn.id}`;
    if (!recentPostTopicKeys.has(postTopic)) {
      const tpl = pickUnusedTemplate(
        TRANSFER_DEAL_TEMPLATES.slice(0, 2),
        recentPostTemplateIds,
        `${genKey}-put`,
      );
      recentPostTemplateIds.add(tpl.id);
      newPosts.push(
        instantiateCommunityPost({
          template: tpl,
          ctx: {
            ...baseCtx,
            player: starIn.name,
            playerOvr: starIn.ovr,
            otherClub: fromClub,
          },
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
      // v11.5.0: strict timing gate (offseason deal → opening 2 rounds, mid-season deal → within 2 rounds)
      return isTransferNewsTimely(t, transferNewsNow);
    });
    const shouldBroadcast = Boolean(unseenBigMove);

    if (shouldBroadcast && unseenBigMove) {
      const topicKey = getWorldTransferNewsKey(unseenBigMove);
      newlyPublishedTransferNewsKeys.push(topicKey);
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-wmove`, 4);
      const feeText = unseenBigMove.feeM > 0 ? `추정 이적료 €${unseenBigMove.feeM}M` : '자유계약 FA';
      newItems.push({
        id: `${genKey}-world-bigdeal`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: '이적 전문 기자 · Here We Go',
        priority: unseenBigMove.ovr >= 85 ? 95 : 88,
        topicKey,
        headline: `[Here We Go] ${unseenBigMove.fromClubName} ➔ ${unseenBigMove.toClubName}, ${unseenBigMove.playerName}(OVR ${unseenBigMove.ovr}) 대형 오피셜!`,
        body: `${josa(unseenBigMove.toClubName, '이/가')} ${feeText} 조건으로 ${unseenBigMove.fromClubName}의 핵심 자원 ${unseenBigMove.playerName}(${unseenBigMove.age}세 · OVR ${unseenBigMove.ovr})${josaOf(unseenBigMove.playerName, '을/를')} 전격 영입하며 전력을 대폭 끌어올렸습니다.`,
        spoilerTag: `${unseenBigMove.fromClubName} ➔ ${unseenBigMove.toClubName} · ${unseenBigMove.feeM > 0 ? `€${unseenBigMove.feeM}M` : 'FA'} 빅딜`,
        visualMeta: {
          kind: 'transfer_here_we_go',
          leftLabel: unseenBigMove.fromClubName,
          rightLabel: unseenBigMove.toClubName,
          leftColor: '#f43f5e',
          rightColor: '#38bdf8',
          playerName: unseenBigMove.playerName,
          playerSeed: unseenBigMove.playerId,
          playerOvr: unseenBigMove.ovr,
          playerPosition: unseenBigMove.position,
          badgeText: `HERE WE GO · ${unseenBigMove.feeM > 0 ? `€${unseenBigMove.feeM}M` : 'FREE'}`,
        },
        comments: [
          {
            author: h1,
            text: `${unseenBigMove.toClubName} 또 핵심 포지션 긁어가네 ㅋㅋㅋ 이번 시즌 우승 작정했냐`,
            likes: 214 + (stableHash(`${genKey}-ail1`) % 150),
          },
          {
            author: h2,
            text: `${unseenBigMove.fromClubName} 팬들 오열 중 ㅋㅋㅋ 대체 누구로 메우려고 팔았냐`,
            likes: 146 + (stableHash(`${genKey}-ail2`) % 105),
          },
          {
            author: h3,
            text: `ㄴ 우리 팀이랑 맞대결할 때 저 선수 전담 마크 딱 걸어놔야겠네 ㄷㄷ`,
            likes: 98 + (stableHash(`${genKey}-ail3`) % 75),
            isReply: true,
          },
          {
            author: h4,
            text: `유럽 이적시장 진짜 치열하게 돌아가네. 전력 수치 바로 뛰었을 듯`,
            likes: 76 + (stableHash(`${genKey}-ail4`) % 60),
          },
        ],
      });

      const postTopic = `post-worldtrade-${unseenBigMove.playerId}`;
      if (!recentPostTopicKeys.has(postTopic)) {
        const tpl = pickUnusedTemplate(
          WORLD_BIG_TRANSFER_TEMPLATES,
          recentPostTemplateIds,
          `${genKey}-pwt`,
        );
        recentPostTemplateIds.add(tpl.id);
        newPosts.push(
          instantiateCommunityPost({
            template: tpl,
            ctx: {
              ...baseCtx,
              fromClub: unseenBigMove.fromClubName,
              otherClub: unseenBigMove.toClubName,
              otherPlayer: unseenBigMove.playerName,
              playerOvr: unseenBigMove.ovr,
              feeM: unseenBigMove.feeM,
            },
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
    round >= Math.max(24, totalRounds - 10);
  if (lateSeasonContractWindow && round % 3 === 1) {
    const youthSet = new Set(youthGraduateIds);
    const likelyExpiring = validSquad
      .filter(
        (p) =>
          !p.isYouthAcademy &&
          !youthSet.has(p.id) &&
          !isPlayerRetiringLocked(p) &&
          (p.isLegend || (getPlayerAge(p) >= 22 && p.ovr >= 84)),
      )
      .sort((a, b) => b.ovr - a.ovr);
    const targetExp = likelyExpiring.find(
      (p) => !allSeenNewsTopicKeys.has(`fa-exp-${p.id}`),
    );
    if (targetExp) {
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-faexp`, 4);
      newItems.push({
        id: `${genKey}-fa-contract-spoiler`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: '구단 전담 기자 · 라커룸 속보',
        priority: 91,
        topicKey: `fa-exp-${targetExp.id}`,
        headline: `[재계약 비상] ${targetExp.name}(OVR ${targetExp.ovr}), 시즌 종료 후 계약 만료… 재계약 협상 난항`,
        body: `시즌 막바지에 접어든 가운데 ${userClubName} 핵심 자원 ${josa(targetExp.name, '과/와')}의 재계약 협상이 난항을 겪고 있습니다.${targetExp.awakening ? ' 다행히 직접 각성시켜 키워낸 선수라 충성도 30% 할인이 기대되지만,' : ''} 오프시즌 재계약 자금을 미리 확보하지 못하면 FA로 경쟁 구단에 빼앗길 수 있습니다.`,
        spoilerTag: `오프시즌 재계약 대상 유력 · 현금 자금 준비 권장`,
        visualMeta: {
          kind: 'fa_contract_drama',
          leftLabel: userClubName,
          rightLabel: 'FA RISK',
          leftColor: userClubPrimaryColor,
          rightColor: '#f59e0b',
          playerName: targetExp.name,
          playerSeed: targetExp.id,
          playerOvr: targetExp.ovr,
          playerPosition: targetExp.position,
          badgeText: 'CONTRACT EXPIRING · 재계약 경고',
        },
        comments: [
          {
            author: h1,
            text: `제발 현금 아껴놔라!! ${targetExp.name} FA로 라이벌 가면 진짜 억장 무너진다 ㅠㅠ`,
            likes: 238 + (stableHash(`${genKey}-fal1`) % 150),
          },
          {
            author: h2,
            text: `우승 상금 최대로 타야 오프시즌 재계약 방어할 수 있겠네… 남은 경기 다 이기자`,
            likes: 162 + (stableHash(`${genKey}-fal2`) % 110),
          },
          {
            author: h3,
            text: `ㄴ ${targetExp.awakening ? '각성시킨 애는 충성도 30% 할인 들어가서 그나마 다행임 ㅋㅋ' : '에이스 몇 명 동시에 만료되면 결국 선택과 집중해야 됨 ㄹㅇ'}`,
            likes: 118 + (stableHash(`${genKey}-fal3`) % 85),
            isReply: true,
          },
          {
            author: h4,
            text: `타 구단 단장들이 벌써 에이전트랑 접촉 중이라는 루머 도네 ㄷㄷ`,
            likes: 91 + (stableHash(`${genKey}-fal4`) % 70),
          },
        ],
      });

      const postTopic = `post-faexp-${targetExp.id}`;
      if (!recentPostTopicKeys.has(postTopic)) {
        const tpl = pickUnusedTemplate(
          FA_CONTRACT_DRAMA_TEMPLATES,
          recentPostTemplateIds,
          `${genKey}-pfa`,
        );
        recentPostTemplateIds.add(tpl.id);
        newPosts.push(
          instantiateCommunityPost({
            template: tpl,
            ctx: {
              ...baseCtx,
              player: targetExp.name,
              playerOvr: targetExp.ovr,
            },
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

  // ── B) TRANSFER WINDOW NFS SPOILER OR GOLDEN RACE / WONDERKID / LAST DANCE ──
  if (nearTransferWindow && slumpingAceClubs.length > 0) {
    const target = pick(slumpingAceClubs, `${genKey}-nfs`);
    const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-nfs`, 4);
    newItems.push({
      id: `${genKey}-transfer-nfs`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '이적 전문 기자 · 단독 속보',
      priority: 93,
      topicKey: `nfs-${target.ace.id}`,
      headline: `[단독] ${target.clubName}(${target.rank}위) 추락… 핵심 에이스 ${target.ace.name}(OVR ${target.ace.ovr}) NFS 흔들린다`,
      body: `${nextWinRound}R 이적시장 개장을 앞두고 성적 부진에 빠진 ${target.clubName}의 에이스 ${target.ace.name}에 대한 협상 문이 열릴 조짐입니다. 구단 내부에서도 급매·대형 딜 검토설이 흘러나옵니다.`,
      spoilerTag: `${nextWinRound}R 이적창 · ${target.clubName} NFS 해제 유력`,
      visualMeta: {
        kind: 'transfer_war_hijack',
        leftLabel: target.clubName,
        rightLabel: `${userClubName}?`,
        leftColor: '#ef4444',
        rightColor: userClubPrimaryColor,
        playerName: target.ace.name,
        playerSeed: target.ace.id,
        playerOvr: target.ace.ovr,
        playerPosition: target.ace.position,
        badgeText: `${nextWinRound}R NFS 해제 유력`,
      },
      comments: [
        {
          author: h1,
          text: `${target.clubName} ${target.rank}위 쳐박힌 거 보소 ㅋㅋㅋ ${target.ace.name} 탈출 각 씨게 잡았네`,
          likes: 231 + (stableHash(`${genKey}-nfsl1`) % 160),
        },
        {
          author: h2,
          text: `이거 ${nextWinRound}R 열리자마자 현금 얹어서 바로 찔러봐야 됨 ㄹㅇ`,
          likes: 158 + (stableHash(`${genKey}-nfsl2`) % 110),
        },
        {
          author: h3,
          text: `ㄴ 다른 빅클럽이 하이재킹 걸어올 듯 ㅋㅋ 현금 넉넉하게 쟁여놔라`,
          likes: 112 + (stableHash(`${genKey}-nfsl3`) % 85),
          isReply: true,
        },
        {
          author: h4,
          text: `만약 끝까지 강등권 떨어지면 여름에 바이아웃 세일까지 열릴 수도 있음 ㄷㄷ`,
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
        headline: `[득점 레이스] ${userClubName} ${ourTopScorer.p.name}, 시즌 ${ourTopScorer.st!.goals}골 돌파… 리그 최정상 폭격기 등극`,
        body: `매 라운드 날카로운 결정력을 뽐내는 ${ourTopScorer.p.name}(${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움 · 평점 ${ourTopScorer.st!.avgRating.toFixed(2)})${josaOf(ourTopScorer.p.name, '이/가')} 올 시즌 골든부트와 최우수 선수 유력 후보로 떠올랐습니다.`,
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
          badgeText: `GOLDEN RACE · ${ourTopScorer.st!.goals}G ${ourTopScorer.st!.assists}A`,
        },
        comments: [
          {
            author: h1,
            text: `${ourTopScorer.p.name} 슈팅 감각 진짜 물올랐네 ㅋㅋ 골대만 보면 꽂아버리네`,
            likes: 182 + (stableHash(`${genKey}-gl1`) % 130),
          },
          {
            author: h2,
            text: `이 페이스면 득점왕이랑 발롱도르 둘 다 노려볼 만하다 ㄷㄷ`,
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
          headline: `"라스트 댄스" ${vet.clubName} 베테랑 ${vet.player.name}(${getPlayerAge(vet.player)}세), 올 시즌 끝으로 은퇴 시사`,
          body: `${josa(vet.player.name, '이/가')} 현지 인터뷰에서 이번 시즌을 끝으로 축구화를 벗겠다는 뜻을 밝혔습니다. 이에 따라 이적시장 매물에서도 제외됩니다.`,
          spoilerTag: `은퇴 예정 · 이적 불가`,
          visualMeta: {
            kind: 'veteran_farewell',
            leftLabel: vet.clubName,
            leftColor: vet.clubColor || '#ef4444',
            playerName: vet.player.name,
            playerSeed: vet.player.id,
            playerOvr: vet.player.ovr,
            playerAge: getPlayerAge(vet.player),
            playerPosition: vet.player.position,
            badgeText: `LAST DANCE · ${getPlayerAge(vet.player)}세 은퇴 예고`,
          },
          comments: [
            {
              author: h1,
              text: `${vet.player.name}도 이제 가는구나… 한 시대가 끝나는 느낌이라 뭉클하네 ㅠㅠ`,
              likes: 165 + (stableHash(`${genKey}-retl1`) % 110),
            },
            {
              author: h2,
              text: `은퇴 시즌이라 이적시장 잠금 걸려있더라. 마지막 불꽃 잘 태우길`,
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
          headline: `유럽이 주목하는 ${getPlayerAge(star.player)}세 초신성 ${star.player.name}(${star.clubName}), 차세대 슈퍼스타 예약`,
          body: `${star.clubName}의 어린 재능 ${star.player.name}(OVR ${star.player.ovr})${josaOf(star.player.name, '이/가')} 연일 압도적 경기력을 선보이며 빅클럽 스카우트들의 레이더망을 뜨겁게 달구고 있습니다.`,
          spoilerTag: `차기 시즌 폭풍 성장 후보`,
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
            badgeText: `WONDERKID · ${getPlayerAge(star.player)}세 초신성`,
          },
          comments: [
            {
              author: h1,
              text: `${getPlayerAge(star.player)}살에 벌써 OVR ${star.player.ovr} 실화냐 ㅋㅋ 재능 진짜 개사기네`,
              likes: 148 + (stableHash(`${genKey}-yl1`) % 120),
            },
            {
              author: h2,
              text: `다음 오프시즌 지나면 OVR 훅 오를 듯. 몸값 더 오르기 전에 노려봐라`,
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
      headline: `🔥 "+${megaAwakened.awakening!.ovrGain} 초대박 대각성" ${megaAwakened.name}, 유럽 최고의 육성 신화`,
      body: `OVR ${megaAwakened.awakening!.originalOvr}에서 ${josa(awkAfterOvr, '으로/로')} 폭풍 성장한 ${josa(megaAwakened.name, '을/를')} 두고 현지 언론은 "${userClubName} 감독의 육성 안목이 이적시장을 뒤흔들었다"고 극찬했습니다.`,
      spoilerTag: `대각성 +${megaAwakened.awakening!.ovrGain} · 재계약 충성도 -30%`,
      visualMeta: {
        kind: 'training_awakening',
        leftColor: userClubPrimaryColor,
        playerName: megaAwakened.name,
        playerSeed: megaAwakened.id,
        ovrBefore: megaAwakened.awakening!.originalOvr,
        playerOvr: awkAfterOvr,
        playerPosition: megaAwakened.position,
        badgeText: `🔥 MEGA AWAKENING +${megaAwakened.awakening!.ovrGain}`,
      },
      comments: [
        {
          author: h1,
          text: `아니 OVR ${megaAwakened.awakening!.originalOvr}짜리를 ${josa(awkAfterOvr, '으로/로')} 만들어놓네 ㅋㅋㅋ 감독이 아니라 연금술사냐`,
          likes: 342 + (stableHash(`${genKey}-mgl1`) % 220),
        },
        {
          author: h2,
          text: `우리 팀이었으면 진작 벤치 썩히다 헐값에 팔았을 텐데 개부럽다 진심;;`,
          likes: 204 + (stableHash(`${genKey}-mgl2`) % 140),
        },
        {
          author: h3,
          text: `심지어 직접 키운 각성 선수라 재계약 충성도 -30% 할인까지 붙는다며? 진짜 육성 레전드네 ㅋㅋㅋㅋ`,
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
      sourceLabel: '훈련장 긴급 리포트',
      priority: 86,
      topicKey: `prem-${p.id}`,
      headline: `⚡ ${p.name}, 훈련장 완벽 장악… "큰 경기 한 방이면 각성 대폭발 직전"`,
      body: `코칭스태프에 따르면 잠재력이 꿈틀대고 있는 ${p.name}(OVR ${p.ovr})${josaOf(p.name, '이/가')} 강팀전이나 결정적 무대에서 한 방을 터뜨리면 초대형 도약이 임박한 상태입니다.`,
      spoilerTag: `⚡꿈틀 활성 · 선발 기용 & 시너지 4선+ 유지`,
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
          text: `${p.name} 요즘 훈련장 영상 봤는데 폼 미쳤더라 ㅋㅋ 조만간 한 건 터뜨린다`,
          likes: 164 + (stableHash(`${genKey}-prl1`) % 120),
        },
        {
          author: h2,
          text: `시너지 4선 절대 깨지 말고 계속 선발 박아놔라!! 지금이 타이밍임`,
          likes: 112 + (stableHash(`${genKey}-prl2`) % 85),
        },
        {
          author: h3,
          // v12.81.0: from 30 (new age) the step-up is a roll — 30~31 at least hold, 32+ a late bloom or a hold
          text:
            getPlayerAge(p) + 1 >= 32
              ? `베테랑이라 보장은 없는데 꿈틀이면 오프시즌에 늦게 핀 꽃 한 번 노려볼 만함`
              : getPlayerAge(p) + 1 >= 30
                ? `시즌 안에 안 터져도 오프시즌에 최소 유지는 한다 잘하면 +2`
                : `설령 시즌 안에 안 터져도 오프시즌에 +2~+3 스텝업 보장이라 손해 없음 개꿀`,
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
      headline: `[훈련장 비하인드] ${p.name}, 집중 육성 숙련도 ${pct}% 돌파`,
      body: `${userClubName} 훈련장에서 ${p.name}의 날카로운 움직임이 화제입니다. 주포지션과 시너지 4선 이상을 유지하면 곧 ⚡잠재력 꿈틀 전조가 열릴 전망입니다.`,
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
    !recentNewsTopicKeys.has(tacticsExpTopicKey)
  ) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tac`, 3);
    const streakN = exposure.consecutiveExactStreak;
    const dangerHeadlines = [
      `⚠️ "패턴이 완전히 읽혔다"… 라이벌 감독들, ${userClubName}의 ${formation}·${tacName} 맞춤 파훼 준비`,
      `⚠️ ${streakN}경기째 같은 ${formation}… 상대 분석팀, ${userClubName} 공략 영상 돌려 본다`,
      `⚠️ "어디로 올지 다 안다" — ${userClubName}의 ${tacName}, 이제 상대가 먼저 움직인다`,
    ];
    const warningHeadlines = [
      `🔍 리그 분석관들, ${userClubName}의 반복되는 ${formation} (${tacName}) 전개 집중 해부`,
      `🔍 ${userClubName}의 ${formation}, 슬슬 상대 전력분석 노트에 오르기 시작했다`,
      `🔍 같은 판을 ${streakN}경기째… ${userClubName} ${tacName}에 쌓이는 상대 데이터`,
    ];
    const bodies = [
      `최근 ${streakN}경기 연속 동일 전술이 이어지면서 강팀 감독들이 하프타임 전부터 맞춤형 카운터 전술을 꺼내 들 가능성이 커졌습니다.`,
      `포메이션과 전술이 ${streakN}경기째 그대로입니다. 상대 벤치는 이미 대응 그림을 그려 두었고, 빅매치일수록 그 준비가 먼저 드러날 전망입니다.`,
      `전력분석관들은 "${formation} 배치와 ${tacName} 운영이 몇 경기째 같다"며 상대가 미리 대비한 압박과 역습을 경계해야 한다고 짚었습니다.`,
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
      spoilerTag: `전술 노출도 ${Math.round(exposure.exposureScore)} · 포메이션/전술 변주 권장`,
      visualMeta: {
        kind: 'tactical_pressure',
        leftColor: userClubPrimaryColor,
        playerName: momPlayerObj?.name ?? userClubName,
        playerSeed: momPlayerObj?.id ?? 'tac-player',
        playerOvr: momPlayerObj?.ovr,
        badgeText: `⚠️ ${formation} · ${tacName} 노출 ${Math.round(exposure.exposureScore)}`,
      },
      comments: [
        {
          author: h1,
          text: `아니 ${exposure.consecutiveExactStreak}경기째 똑같은 전술만 돌리는데 상대가 모를 수가 있냐고 ㅋㅋㅋ`,
          likes: 184 + (stableHash(`${genKey}-tl1`) % 130),
        },
        {
          author: h2,
          text: `다음 빅매치에서 전반부터 카운터 쳐맞고 후회하지 말고 제발 한 번만 변주하자`,
          likes: 118 + (stableHash(`${genKey}-tl2`) % 95),
        },
        {
          author: h3,
          text: `ㄴ 포메이션이든 전술이든 몇 경기 바꿔 주면 노출도 내려가던데 감독 고집이 너무 셈 ㄹㅇ`,
          likes: 76 + (stableHash(`${genKey}-tl3`) % 60),
          isReply: true,
        },
      ],
    });
  }

  // ── D2) v11.4.2 DEDICATED UCL COVERAGE (Final Preview / Final Result / Knockouts / Big-Club Nights) ──
  const isUclComp = competition === 'ucl';
  let handledByUclSpecial = false;
  if (isUclComp && ucl) {
    const UCL_KO_STAGE_LABEL: Record<string, string> = {
      playoff: 'UCL 플레이오프',
      r16: 'UCL 16강',
      qf: 'UCL 8강',
      sf: 'UCL 4강',
      final: 'UCL 결승',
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
      const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-uclfinres`, 4);
      newItems.push({
        id: `${genKey}-ucl-final-result`,
        round,
        competition: 'ucl',
        category: 'media',
        sourceLabel: 'UEFA 챔피언스리그 결승 특보',
        priority: wonFinal ? 118 : 110,
        topicKey: `ucl-final-res-s${seasonNumber}`,
        headline: wonFinal
          ? `👑 [유럽 최정상!!] ${userClubName}, ${finOppName} ${finScore} 제압하고 빅이어 들어 올렸다!`
          : `💔 [빅이어 문턱의 눈물] ${userClubName}, ${finOppName}에 ${finScore} 석패… 유럽 정상 코앞에서 멈추다`,
        body: wonFinal
          ? `전 유럽이 숨죽여 지켜본 UEFA 챔피언스리그 결승에서 ${josa(userClubName, '이/가')} ${josa(finOppName, '을/를')} ${josa(finScore, '으로/로')} 꺾고 마침내 빅이어의 주인이 됐습니다. 결승 MOM ${res.momPlayerName}(평점 ${res.momRating.toFixed(1)})${josaOf(res.momPlayerName, '을/를')} 비롯한 선수단의 투혼이 역사를 새로 썼습니다.`
          : `치열했던 UEFA 챔피언스리그 결승 무대에서 ${josa(userClubName, '이/가')} ${finOppName}에게 ${josa(finScore, '으로/로')} 아쉽게 패하며 준우승에 머물렀습니다. 뼈아픈 밤이지만 유럽 최정상 무대까지 올라온 저력은 전 유럽에 강렬한 인상을 남겼습니다.`,
        spoilerTag: wonFinal
          ? `🏆 UCL 우승 · 결승 ${finScore}`
          : `UCL 결승 준우승 · ${finScore}`,
        visualMeta: {
          kind: wonFinal ? 'title_parade' : 'crisis_press',
          leftLabel: userClubName,
          rightLabel: finOppName,
          leftColor: userClubPrimaryColor,
          rightColor: finOppColor,
          scoreText: `${gf} - ${ga}`,
          playerName: res.momPlayerName,
          playerSeed: momPlayerObj?.id ?? res.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: wonFinal ? 'UEFA CHAMPIONS · 빅이어 우승' : 'UCL FINAL RUNNER-UP · 준우승',
          isWin: wonFinal,
          isLoss: !wonFinal,
        },
        comments: wonFinal
          ? [
              { author: h1, text: `우리가 진짜 빅이어를 들었다고?!?! ㅠㅠㅠㅠ 새벽에 눈물 터졌다 진짜 미쳤다!!`, likes: 612 + (stableHash(`${genKey}-ufr1`) % 350) },
              { author: h2, text: `결승에서 ${finOppName} 상대로 ${finScore}라니… ${res.momPlayerName} 동상 세워라 당장!!`, likes: 428 + (stableHash(`${genKey}-ufr2`) % 240) },
              { author: h3, text: `ㄴ 타팀 팬인데 인정할 수밖에 없다. 오늘 경기력은 그냥 유럽 최강 그 자체였음 ㄹㅇ`, likes: 254 + (stableHash(`${genKey}-ufr3`) % 160), isReply: true },
              { author: h4, text: `이제 다음 시즌 디펜딩 챔피언으로 유럽 2연패 가즈아!!`, likes: 186 + (stableHash(`${genKey}-ufr4`) % 120) },
            ]
          : [
              { author: h1, text: `결승까지 진짜 고생 많았다… 마지막 한 걸음이 너무 아쉽다 ㅠㅠ`, likes: 382 + (stableHash(`${genKey}-ufr1`) % 220) },
              { author: h2, text: `${finOppName} 상대로 끝까지 잘 싸웠음. 내년엔 반드시 빅이어 되찾아오자`, likes: 244 + (stableHash(`${genKey}-ufr2`) % 150) },
              { author: h3, text: `ㄴ 준우승 상금도 든든하니까 여름에 약점 보강해서 다시 도전하자!!`, likes: 162 + (stableHash(`${genKey}-ufr3`) % 110), isReply: true },
              { author: h4, text: `결승 무대 경험 자체가 스쿼드한테 엄청 큰 자산 될 듯`, likes: 118 + (stableHash(`${genKey}-ufr4`) % 80) },
            ],
      });
      newPosts.push({
        id: `${genKey}-post-ucl-final-res`,
        round,
        competition: 'ucl',
        boardTag: wonFinal ? '개념글' : '속보',
        title: wonFinal
          ? `[속보] ${userClubName} 챔피언스리그 우승 확정!! ${finOppName} ${finScore} 격파 레전드 경기 ㄷㄷ`
          : `[결승 후기] ${userClubName} vs ${finOppName} ${finScore}… 빅이어 코앞에서 아쉽다 ㅠㅠ`,
        author: h1,
        body: wonFinal
          ? `별들의 전쟁 최종 승자는 ${userClubName}이었다!! ${finOppName} 상대로 ${finScore} 승리, MOM ${res.momPlayerName}(${res.momRating.toFixed(1)}) 미친 활약으로 빅이어 들어 올림 ㅋㅋ 오늘 밤 잠 다 잤다!!`
          : `결승전 특유의 살벌한 압박 속에서 ${finOppName}에게 ${josa(finScore, '으로/로')} 석패… 그래도 여기까지 올라온 것만으로도 박수받을 자격 충분하다. 다음 시즌 설욕전 기대한다.`,
        views: wonFinal ? 18420 + (stableHash(`${genKey}-ufv`) % 6500) : 12800 + (stableHash(`${genKey}-ufv`) % 4200),
        upvotes: wonFinal ? 980 + (stableHash(`${genKey}-ufu`) % 450) : 520 + (stableHash(`${genKey}-ufu`) % 260),
        downvotes: 18 + (stableHash(`${genKey}-ufd`) % 35),
        comments: [
          { author: h2, text: wonFinal ? `역대급 챔스 결승이었다 ㄹㅇ 소름이 안 가심` : `아 진짜 연장/후반 찬스 하나만 들어갔어도 ㅠㅠ`, likes: 312 },
          { author: h3, text: wonFinal ? `감독님 전술 완성도 보소 유럽 제패 ㄷㄷ` : `수고했다 선수들아 고개 숙이지 마라`, likes: 214, isReply: true },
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
        headline: `🔥 [UCL 결승 D-DAY] 빅이어까지 단 90분! ${userClubName} vs ${finOppName}, 유럽 최강을 가리는 운명의 단판 승부`,
        body: `유럽 최고의 클럽을 가리는 챔피언스리그 결승 대진이 완성됐습니다. ${finOppStr >= 84 ? `전력 ${finOppStr.toFixed(1)}의 초강호 ` : ''}${josa(finOppName, '과/와')} 빅이어를 놓고 맞붙는 ${josa(userClubName, '은/는')} 총력전 라인업과 맞춤 전술로 역사의 한 페이지를 겨냥합니다.`,
        spoilerTag: `🏆 UCL 결승 임박 · vs ${finOppName}`,
        visualMeta: {
          kind: 'ucl_knockout_night',
          leftLabel: userClubName,
          rightLabel: finOppName,
          leftColor: userClubPrimaryColor,
          rightColor: finOppColor,
          scoreText: 'FINAL',
          playerName: ourTopScorer?.p.name ?? momPlayerObj?.name ?? userClubName,
          playerSeed: ourTopScorer?.p.id ?? momPlayerObj?.id ?? 'ucl-final',
          playerOvr: ourTopScorer?.p.ovr ?? momPlayerObj?.ovr,
          playerPosition: ourTopScorer?.p.position ?? momPlayerObj?.position,
          badgeText: 'UCL FINAL · 빅이어 운명의 결승',
        },
        comments: [
          { author: h1, text: `드디어 챔스 결승이다 ㄷㄷㄷ 심장 터질 것 같네 ${finOppName} 꺾고 빅이어 들자!!`, likes: 486 + (stableHash(`${genKey}-ufp1`) % 260) },
          { author: h2, text: `단판 결승이니까 체력·사기 100% 맞추고 전술 노출도 체크 필수!!`, likes: 312 + (stableHash(`${genKey}-ufp2`) % 180) },
          { author: h3, text: `ㄴ ${finOppName} 화력 장난 아니던데 수비 라인 집중력이 승부 가를 듯 ㄹㅇ`, likes: 194 + (stableHash(`${genKey}-ufp3`) % 120), isReply: true },
          { author: h4, text: `유럽 전역이 이 경기만 기다린다. 오늘 밤 새 역사가 쓰인다`, likes: 152 + (stableHash(`${genKey}-ufp4`) % 95) },
        ],
      });
      newPosts.push({
        id: `${genKey}-post-ucl-final-prev`,
        round,
        competition: 'ucl',
        boardTag: '실시간',
        title: `[결승 D-DAY] ${userClubName} vs ${finOppName} 챔스 결승전 예상 스코어 투표 간다 ㄷㄷ`,
        author: h1,
        body: `드디어 빅이어 결승전까지 왔다!! 상대는 ${finOppName}(전력 ${finOppStr.toFixed(1)}). 단판 승부라 한 방에 갈릴 텐데 님들 예상 스코어랑 키플레이어 누구 봄?`,
        views: 14650 + (stableHash(`${genKey}-ufpv`) % 4800),
        upvotes: 640 + (stableHash(`${genKey}-ufpu`) % 310),
        downvotes: 14 + (stableHash(`${genKey}-ufpd`) % 25),
        comments: [
          { author: h2, text: `${ourTopScorer?.p.name ?? '우리 에이스'} 결승골 박고 2-1 우승 간다 ㄹㅇ`, likes: 248 },
          { author: h3, text: `전반 버티고 후반 교체 카드로 승부 보면 무조건 잡는다`, likes: 164, isReply: true },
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
      if (latestUserTie) {
        const { stageKey, tie } = latestUserTie;
        const stageKo = UCL_KO_STAGE_LABEL[stageKey] ?? 'UCL 토너먼트';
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
        const advanced = isLeg2 && tie.winnerId === USER_CLUB_ID;
        const eliminated = isLeg2 && Boolean(tie.winnerId) && tie.winnerId !== USER_CLUB_ID;
        const wonLeg = lgf > lga;
        const lostLeg = lgf < lga;
        const koHasLateWinner = Boolean(
          legRes.events?.some((ev) => ev.type === 'goal' && ev.minute >= 85),
        );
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
          ? `🔥 [${stageKo} 돌파!!] ${userClubName}, ${isBigGiant ? '유럽 강호 ' : ''}${tieOppName} ${josa(aggText, '으로/로')} 격파하고 다음 라운드 진출!`
          : eliminated
            ? `💔 [${stageKo} 탈락] ${userClubName}, ${tieOppName}에 ${josa(aggText, '으로/로')} 무릎… 유럽 여정 마침표`
            : wonLeg
              ? `⚡ [${stageKo} 1차전 기선제압] ${userClubName}, ${isBigGiant ? '강호 ' : ''}${tieOppName} ${legScore} 완파… 2차전 유리한 고지!`
              : lostLeg
                ? `🚨 [${stageKo} 1차전 적신호] ${userClubName}, ${tieOppName}에 ${legScore} 패배… 2차전 대역전극 절실`
                : `[${stageKo} 1차전 혈투] ${userClubName}, ${josa(tieOppName, '과/와')} ${legScore} 팽팽한 균형… 2차전서 운명 가른다`;

        newItems.push({
          id: `${genKey}-ucl-ko-${stageKey}-${isLeg2 ? 'l2' : 'l1'}`,
          round,
          competition: 'ucl',
          category: 'tactics',
          sourceLabel: `UEFA 챔피언스리그 · ${stageKo}`,
          priority: koPriority,
          topicKey: `ucl-ko-${stageKey}-${isLeg2 ? 'l2' : 'l1'}-s${seasonNumber}`,
          headline: koHeadline,
          body: isLeg2
            ? `${stageKo} 2차전(${legScore}) 끝에 ${josa(aggText, '으로/로')} 승부가 갈렸습니다. ${advanced ? `MOM ${legRes.momPlayerName}(평점 ${legRes.momRating.toFixed(1)})의 활약을 앞세워 ${stageKey === 'sf' ? '꿈의 UCL 결승 무대' : '다음 토너먼트'}로 당당히 올라섰습니다.` : `끝까지 추격했지만 ${tieOppName}의 벽을 넘지 못하며 아쉬운 유럽 원정을 마무리했습니다.`}`
            : `${stageKo} 1차전에서 ${isBigGiant ? `유럽 최강급 전력(${tieOppStr.toFixed(1)})의 ` : ''}${josa(tieOppName, '과/와')} 격돌해 ${josa(legScore, '을/를')} 기록했습니다. MOM ${legRes.momPlayerName}(평점 ${legRes.momRating.toFixed(1)})의 활약 속에 운명의 2차전 승부에 전 유럽의 시선이 쏠립니다.`,
          spoilerTag: isLeg2
            ? `${stageKo} ${advanced ? '진출' : '탈락'} · ${aggText}`
            : `${stageKo} 1차전 ${legScore} · 2차전 예정`,
          visualMeta: {
            kind: eliminated || lostLeg ? 'crisis_press' : koHasLateWinner ? 'dramatic_comeback' : 'ucl_knockout_night',
            leftLabel: userClubName,
            rightLabel: tieOppName,
            leftColor: userClubPrimaryColor,
            rightColor: tieOppColor,
            scoreText: legScore,
            playerName: legRes.momPlayerName,
            playerSeed: momPlayerObj?.id ?? legRes.momPlayerName,
            playerOvr: momPlayerObj?.ovr,
            playerPosition: momPlayerObj?.position,
            badgeText: `${stageKo} · ${isLeg2 ? aggText : '1ST LEG'}`,
            isWin: advanced || (!isLeg2 && wonLeg),
            isLoss: eliminated || (!isLeg2 && lostLeg),
          },
          comments: [
            {
              author: h1,
              text: advanced
                ? `${tieOppName} 상대로 ${josa(stageKo, '을/를')} 뚫어버리네 ㅋㅋㅋㅋ 진짜 유럽 빅클럽 다 됐다!!`
                : eliminated
                  ? `아 ${aggText} 너무 아깝다 ㅠㅠ 그래도 챔스 ${stageKo}에서 ${tieOppName}랑 대등하게 붙었음`
                  : wonLeg
                    ? `1차전 ${legScore} 승리면 2차전 운영 엄청 편해졌다 ㅋㅋㅋ ${legRes.momPlayerName} 폼 미쳤다`
                    : `2차전 홈/원정에서 뒤집으면 된다!! 아직 안 끝났다 끝까지 가보자`,
              likes: 320 + (stableHash(`${genKey}-ukl1`) % 210),
            },
            {
              author: h2,
              text: isBigGiant
                ? `전력 ${tieOppStr.toFixed(1)}짜리 ${tieOppName} 상대로 이 경기력 나온 거 실화냐 ㄷㄷ`
                : `챔스 토너먼트는 역시 한 골 싸움이라 90분 내내 손에 땀을 쥐게 하네`,
              likes: 196 + (stableHash(`${genKey}-ukl2`) % 130),
            },
            {
              author: h3,
              text: advanced && stageKey === 'sf'
                ? `ㄴ 이제 빅이어까지 딱 한 경기 남았다!! 결승전 준비 제대로 하자!!`
                : `ㄴ 토너먼트에선 체력 관리랑 후반 교체 타이밍이 진짜 생명임 ㄹㅇ`,
              likes: 128 + (stableHash(`${genKey}-ukl3`) % 85),
              isReply: true,
            },
            {
              author: h4,
              text: `오늘 경기 하이라이트 열 번 돌려보는 중 ㅋㅋ 챔스 밤은 역시 다르다`,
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
            ? `[${stageKo}] ${userClubName}, ${tieOppName} ${aggText} 격파!! ${stageKey === 'sf' ? '결승 진출 실화냐 ㄷㄷ' : '다음 라운드 간다 ㅋㅋ'}`
            : `[${stageKo}] ${userClubName} vs ${tieOppName} ${legScore} (${isLeg2 ? aggText : '1차전'}) 경기 후기`,
          author: h1,
          body: `${stageKo} ${isLeg2 ? `2차전(${legScore}, ${aggText})` : `1차전(${legScore})`}에서 ${josa(tieOppName, '와/과')} 정면 승부! MOM ${legRes.momPlayerName}(평점 ${legRes.momRating.toFixed(1)}) 활약에 해축 커뮤 반응 폭발 중.`,
          views: (stageKey === 'sf' ? 11200 : 7800) + (stableHash(`${genKey}-ukv`) % 3800),
          upvotes: (stageKey === 'sf' ? 540 : 320) + (stableHash(`${genKey}-uku`) % 220),
          downvotes: 14 + (stableHash(`${genKey}-ukd`) % 30),
          comments: [
            { author: h2, text: advanced ? `이 기세면 진짜 빅이어까지 노려볼 만하다!!` : `2차전/다음 시즌에 반드시 설욕하자`, likes: 184 },
            { author: h3, text: `챔스 토너먼트 텐션 미쳤네 진짜`, likes: 112, isReply: true },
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
      uGoals - lateUserGoalCount <= oGoals,
  );

  if (lastUserMatch && !handledByUclSpecial) {
    const oppClubObj = clubsById.get(oppId);
    const oppClubColor = oppClubObj?.primaryColor ?? '#64748b';
    const oppStrength = oppClubObj
      ? (oppClubObj.att + oppClubObj.mid + oppClubObj.def) / 3
      : 78;
    const isStrongOpp = isUclComp
      ? oppStrength >= 83.5 || oppRank <= 8
      : oppRank <= 6 || oppStrength >= 82.5;
    const remainingRounds = Math.max(0, totalRounds - round);
    const rankContextLabel = isUclComp
      ? `UCL 리그 페이즈 ${userRank}위`
      : `리그 ${userRank}위`;
    const [h1, h2, h3, h4] = pickDistinctHandles(`${genKey}-match`, 4);

    if (hasLateWinner) {
      const lateGoal = (lastUserMatch.events ?? [])
        .filter((ev) => ev.type === 'goal' && ev.teamId === USER_CLUB_ID && ev.minute >= 85)
        .sort((a, b) => b.minute - a.minute)[0];
      const heroName = lateGoal?.scorerName ?? lastUserMatch.momPlayerName;
      const lateMin = lateGoal?.minute ?? 89;
      newItems.push({
        id: `${genKey}-our-comeback`,
        round,
        competition,
        category: 'media',
        sourceLabel: isUclComp
          ? `UEFA 챔피언스리그 · 극장 매치 리포트`
          : `${outlet} · 극장 매치 리포트`,
        priority: isStrongOpp ? 99 : 96,
        topicKey: `comeback-r${round}`,
        headline: `⚡ [${lateMin}' 극장 결승골!!] ${heroName} 종료 직전 폭발… ${userClubName}, ${isStrongOpp ? '강호 ' : ''}${oppName}에 ${scoreText} 짜릿한 승리!`,
        body: `패색 혹은 무승부 그림자가 짙어지던 ${lateMin}분, ${josa(heroName, '이/가')} 경기장을 뒤흔드는 극장골을 터뜨리며 귀중한 승점 3점을 낚아챘습니다. 팬들은 코너플래그 세리머니에 열광하며 환호했습니다.`,
        spoilerTag: `${lateMin}' 극장골 · ${rankContextLabel}`,
        visualMeta: {
          kind: 'dramatic_comeback',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: heroName,
          playerSeed: momPlayerObj?.id ?? heroName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: `${lateMin}+' LATE WINNER · 극장골`,
          isWin: true,
        },
        comments: [
          {
            author: h1,
            text: `${lateMin}분에 이걸 꽂아버리네 ㅋㅋㅋㅋㅋ 새벽에 소리 질렀다 진짜 미쳤다!!`,
            likes: 342 + (stableHash(`${genKey}-cml1`) % 220),
          },
          {
            author: h2,
            text: `${heroName} 코너플래그 슬라이딩할 때 소름 돋았다… 이게 강팀의 위닝 멘탈리티지`,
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
            text: `막판 총공세 승부수랑 교체 타이밍이 신의 한 수였네 ㄹㅇ`,
            likes: 96 + (stableHash(`${genKey}-cml4`) % 70),
          },
        ],
      });
    } else if (uGoals >= oGoals + 3 || (uGoals > oGoals && isStrongOpp)) {
      const winHeadlines = isUclComp
        ? [
            `⭐ [UCL 빅매치] ${userClubName}, 유럽 강호 ${oppName} ${scoreText} 제압… ${lastUserMatch.momPlayerName} 원맨쇼`,
            `🔥 [별들의 전쟁] ${userClubName}, ${oppName} 상대로 ${scoreText} 완승… 16강 직행 청신호`,
            `"유럽이 놀랐다" ${lastUserMatch.momPlayerName} 맹활약 앞세운 ${userClubName}, ${oppName} ${scoreText} 격파`,
          ]
        : [
            `"완벽한 화력쇼" ${userClubName}, ${oppName} ${scoreText} 대파… ${lastUserMatch.momPlayerName} 원맨쇼`,
            `"명장의 수싸움" ${userClubName}, ${round >= 6 ? `${oppName}(${oppRank}위)` : `강호 ${oppName}`} 상대로 ${scoreText} 완승`,
            `"절정의 폼" ${lastUserMatch.momPlayerName} 맹활약 앞세운 ${userClubName}, ${oppName} ${scoreText} 격파`,
          ];
      const bigWinVisualKind =
        uGoals >= 4 || (uGoals >= 3 && momPlayerObj?.position === 'FW')
          ? 'hattrick_blitz'
          : momPlayerObj?.position === 'GK' || (oGoals === 0 && momPlayerObj?.position === 'DF')
            ? 'gk_heroics'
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
          ? `UEFA 챔피언스리그 · 빅매치 리포트`
          : `전술 분석 칼럼 · ${outlet}`,
        priority: isUclComp && isStrongOpp ? 97 : uGoals >= oGoals + 3 ? 94 : isStrongOpp ? 90 : 85,
        topicKey: `bigwin-r${round}`,
        headline: pick(winHeadlines, `${genKey}-wh`),
        body: `치밀한 경기 운영과 압도적 공격 전개로 ${isStrongOpp ? '강호 ' : ''}${josa(oppName, '을/를')} 무력화했습니다. MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})의 활약으로 ${josa(rankContextLabel, '을/를')} 질주 중입니다.`,
        spoilerTag: `${rankContextLabel} · MOM ${lastUserMatch.momPlayerName} (${lastUserMatch.momRating.toFixed(1)})`,
        visualMeta: {
          kind: bigWinVisualKind,
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: lastUserMatch.momPlayerName,
          playerSeed: momPlayerObj?.id ?? lastUserMatch.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: isUclComp
            ? 'UCL BIG MATCH VICTORY'
            : uGoals >= oGoals + 3
              ? 'DOMINANT WIN · 대승'
              : 'BIG MATCH VICTORY',
          isWin: true,
        },
        comments: [
          {
            author: h1,
            text: `${lastUserMatch.momPlayerName} 오늘 혼자 경기장 찢어놨네 ㅋㅋㅋㅋ 평점 ${lastUserMatch.momRating.toFixed(1)} 미쳤다`,
            likes: 274 + (stableHash(`${genKey}-wl1`) % 210),
          },
          {
            author: h2,
            text: `${oppName} 수비수들 영혼 탈출한 거 보고 웃음 참느라 혼났다 진짜 ㅋㅋ`,
            likes: 168 + (stableHash(`${genKey}-wl2`) % 130),
          },
          {
            author: h3,
            text: isUclComp
              ? `ㄴ 챔스에서 ${josa(oppName, '을/를')} 이 정도로 누르면 빅이어 우승 후보 확정 아니냐 ㄷㄷ`
              : round >= 20
                ? `ㄴ 이 폼이면 트레블에 왕조까지 그냥 각 잡히는데? ㄷㄷ`
                : `ㄴ 시즌 초반부터 팀 완성도가 이 정도면 올해 진짜 기대된다 ㄷㄷ`,
            likes: 112 + (stableHash(`${genKey}-wl3`) % 95),
            isReply: true,
          },
          {
            author: h4,
            text: `중원 압박이랑 전담 마크 수싸움이 완벽했음. 명장 인정`,
            likes: 88 + (stableHash(`${genKey}-wl4`) % 65),
          },
        ],
      });
    } else if (uGoals < oGoals) {
      const lossHeadlines = isUclComp
        ? [
            `"유럽 무대의 높은 벽" ${userClubName}, ${oppName}에 ${scoreText} 패배… UCL 순위 경쟁 비상`,
            `"뼈아픈 원정/홈 일격" ${userClubName}, ${oppName}전에서 ${scoreText} 석패`,
            `${oppName}의 노련한 압박에 당했다… ${userClubName}, UCL ${scoreText} 패배로 반등 시급`,
          ]
        : remainingRounds <= 8
          ? [
              `"막판 뼈아픈 발목" ${userClubName}, ${oppName}전 ${scoreText} 패배… 우승 레이스 적신호`,
              `"결정적 승점 손실" ${userClubName}, ${oppName}전에서 치명적 ${scoreText} 패배`,
              `${oppName}의 맞춤 카운터에 당했다… ${userClubName}, 시즌 막판 ${scoreText} 충격패`,
            ]
          : round <= 5
            ? [
                `"시즌 초반 첫 고비" ${userClubName}, ${oppName}전 ${scoreText} 패배… 빠른 재정비 과제`,
                `"아쉬운 초반 일격" ${userClubName}, ${oppName}에 ${scoreText} 덜미`,
                `${oppName}의 역습에 흔들렸다… ${userClubName}, ${scoreText} 패배로 전술 점검 시급`,
              ]
            : [
                `"충격의 ${oppName}전 ${scoreText} 패배"… ${userClubName}, 분위기 반전 비상등`,
                `"무너진 수비 라인" ${userClubName}, ${oppName}전에서 뼈아픈 ${scoreText} 패배`,
                `${oppName}의 맞춤 카운터에 당했다… ${userClubName}, ${scoreText} 패배로 반등 시급`,
              ];
      const timingRebuttalComment = isUclComp
        ? `ㄴ 챔스 리그 페이즈 아직 기회 남았음! 다음 경기 꼭 잡아서 TOP 8 지키자`
        : remainingRounds > 14
          ? `ㄴ 야 아직 ${userRank}위고 남은 경기 한참 많음 ㅋㅋ 한 경기 졌다고 벌써 경질 타령이냐`
          : remainingRounds > 6
            ? `ㄴ 지금 ${userRank}위라 정신만 차리면 충분히 뒤집는다. 다음 경기 무조건 반등하자`
            : remainingRounds > 0
              ? `ㄴ 시즌 막판이라 승점 1점이 피 같은데… 남은 ${remainingRounds}경기 전승 말고 답이 없다 ㅠㅠ`
              : `ㄴ 마지막 경기까지 이렇게 끝나네… 최종 ${userRank}위, 다음 시즌엔 무조건 반등하자 ㅠㅠ`;
      const hadUserInjury = Boolean(
        lastUserMatch.events?.some(
          (ev) =>
            ev.teamId === USER_CLUB_ID &&
            ((ev.type === 'sub' && ev.minute <= 55) || /부상|경련|통증|메디컬/.test(ev.description)),
        ),
      );
      newItems.push({
        id: `${genKey}-our-loss`,
        round,
        competition,
        category: 'media',
        sourceLabel: isUclComp
          ? `UEFA 챔피언스리그 · 긴급 진단`
          : `타블로이드 속보 · 긴급 진단`,
        priority: isStrongOpp ? 94 : oGoals - uGoals >= 2 ? 92 : 83,
        topicKey: `loss-r${round}`,
        headline: pick(lossHeadlines, `${genKey}-lh`),
        body: `${oppName}에게 뼈아픈 패배를 당하며 분위기가 가라앉았습니다. 현지 언론은 "전술 변화와 로테이션으로 빠르게 반등하지 못하면 ${isUclComp ? '유럽 무대 16강 직행' : '순위표'} 경쟁에서 밀릴 수 있다"고 지적했습니다.`,
        spoilerTag: `${rankContextLabel} · 전술/라인업 재정비 필요`,
        visualMeta: {
          kind: hadUserInjury
            ? 'medical_injury_blow'
            : exposure && exposure.tier === 'danger'
              ? 'tactical_pressure'
              : 'crisis_press',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: momPlayerObj?.name ?? userClubName,
          playerSeed: momPlayerObj?.id ?? 'loss-player',
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: isUclComp ? 'UCL PRESSURE · 반등 시급' : 'PRESSURE ON · 반등 시급',
          isLoss: true,
        },
        comments: [
          {
            author: h1,
            text: `아니 ${oppName}한테 ${scoreText} 패배라니… 오늘 경기력 진짜 아쉬웠음`,
            likes: 224 + (stableHash(`${genKey}-ll1`) % 180),
          },
          {
            author: h2,
            text: `상대 맞춤 전술에 말리는데 하프타임에 라인업이나 전술 변주가 조금 늦었던 듯`,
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
            text: `후반 체력 바닥난 주전들 교체 타이밍 좀 당겨라 제발 ㅠㅠ`,
            likes: 76 + (stableHash(`${genKey}-ll4`) % 55),
          },
        ],
      });
    } else {
      const regularMatchVisualKind =
        uGoals > oGoals && (momPlayerObj?.position === 'GK' || (oGoals === 0 && uGoals <= 2))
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
        topicKey: `match-r${round}`,
        headline:
          uGoals > oGoals
            ? `${userClubName}, ${oppName} ${scoreText} 꺾고 승점 3점 수확… ${rankContextLabel} 순항`
            : `${userClubName}, ${josa(oppName, '과/와')} 치열한 접전 끝 ${scoreText} 무승부`,
        body: `MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})${josaOf(lastUserMatch.momPlayerName, '을/를')} 앞세운 ${josa(userClubName, '이/가')} ${josa(isUclComp ? `UCL 리그 페이즈 ${round}라운드` : `${round}라운드`, '을/를')} 마무리했습니다.`,
        spoilerTag: `${rankContextLabel} · ${scoreText}`,
        visualMeta: {
          kind: regularMatchVisualKind,
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: lastUserMatch.momPlayerName,
          playerSeed: momPlayerObj?.id ?? lastUserMatch.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: isUclComp
            ? `UCL MD${round} · ${uGoals > oGoals ? 'VICTORY' : 'DRAW'}`
            : uGoals > oGoals
              ? `ROUND ${round} · VICTORY`
              : `ROUND ${round} · DRAW`,
          isWin: uGoals > oGoals,
        },
        comments: [
          {
            author: h1,
            text:
              uGoals > oGoals
                ? `깔끔하게 승점 3점 챙겼네 ㅋㅋ ${lastUserMatch.momPlayerName} 폼 요즘 국밥이다`
                : `아 이거 이길 수 있었는데 골 결정력이 좀 아쉽네 ㅠㅠ 승점 2점 날린 느낌`,
            likes: 118 + (stableHash(`${genKey}-nl1`) % 95),
          },
          {
            author: h2,
            text: isUclComp
              ? `현재 UCL ${userRank}위면 16강 직행 페이스 좋다. 다음 유럽 원정도 집중하자`
              : `현재 ${userRank}위면 페이스 괜찮음. 훈련장 원석들도 슬슬 출전 시간 챙겨주자`,
            likes: 74 + (stableHash(`${genKey}-nl2`) % 65),
          },
          {
            author: h3,
            text: `ㄴ 다음 강팀전 대비해서 로테이션이랑 전술 변주 잘 챙기자`,
            likes: 51 + (stableHash(`${genKey}-nl3`) % 45),
            isReply: true,
          },
        ],
      });
    }
  }

  // ── E) DIVERSE NON-REPETITIVE COMMUNITY BOARD POSTS (2~3 Fresh Angles Every Round!) ──
  // Slot 1: Match reaction post (Late winner / Big win / Shock loss / Normal match) — guaranteed unique template
  if (lastUserMatch && !handledByUclSpecial) {
    const matchPool = hasLateWinner
      ? DRAMATIC_COMEBACK_TEMPLATES
      : uGoals >= oGoals + 3 || (uGoals > oGoals && oppRank <= 6)
        ? BIG_WIN_TEMPLATES
        : uGoals < oGoals
          ? LOSS_TEMPLATES
          : NORMAL_MATCH_TEMPLATES;
    const tpl = pickUnusedTemplate(matchPool, recentPostTemplateIds, `${genKey}-cmatch`, baseCtx);
    recentPostTemplateIds.add(tpl.id);
    newPosts.push(
      instantiateCommunityPost({
        template: tpl,
        ctx: baseCtx,
        id: `${genKey}-post-match`,
        round,
        competition,
        topicKey: `match-react-r${round}`,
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

  // 3) Rival big club slump & NFS teasing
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
    const isDeficit =
      unseenCommercialCue.tone === 'deficit' ||
      unseenCommercialCue.deferredCashDeltaM < 0;
    const isScandal = unseenCommercialCue.tone === 'scandal';
    const cashTag =
      unseenCommercialCue.deferredCashDeltaM > 0
        ? `오프시즌 정산 +€${unseenCommercialCue.deferredCashDeltaM}M`
        : unseenCommercialCue.deferredCashDeltaM < 0
          ? `오프시즌 정산 -€${Math.abs(unseenCommercialCue.deferredCashDeltaM)}M`
          : unseenCommercialCue.ticketRevenueDeltaM !== 0
            ? `티켓 수익 ${unseenCommercialCue.ticketRevenueDeltaM > 0 ? `+€${unseenCommercialCue.ticketRevenueDeltaM}M` : `-€${Math.abs(unseenCommercialCue.ticketRevenueDeltaM)}M`}`
            : '구단 경영 결정';
    newItems.push({
      id: `${genKey}-commercial-${unseenCommercialCue.id}`,
      round,
      competition,
      category: 'media',
      sourceLabel: `${outlet} · 구단 비즈니스`,
      priority: isDeficit || isScandal ? 95 : 88,
      topicKey: `commercial-${unseenCommercialCue.id}`,
      headline: unseenCommercialCue.headline,
      body: `${unseenCommercialCue.reactionText} 해당 손익은 시즌 종료 후 오프시즌 재정 정산에 일괄 반영됩니다.`,
      spoilerTag: cashTag,
      visualMeta: {
        kind: isDeficit || isScandal ? 'crisis_press' : 'commercial_deal',
        leftColor: userClubPrimaryColor,
        playerName: userClubName,
        playerSeed: unseenCommercialCue.id,
        badgeText: isDeficit
          ? `📉 ${cashTag}`
          : isScandal
            ? `⚠️ 여론 논란 · ${cashTag}`
            : `💼 ${cashTag}`,
      },
      comments: [
        {
          author: h1,
          text: isDeficit
            ? `아니 거기서 먹튀 적자가 터지냐고 ㅠㅠ 여름 재계약 자금 어떡하냐 진짜`
            : isScandal
              ? `팬들 여론 들끓는 거 보소… 실리도 좋은데 선은 지켜야지`
              : `보드진 일 처리 시원하네 ㅋㅋ 오프시즌에 주축 잡을 실탄 든든하다`,
          likes: 185 + (stableHash(`${genKey}-cml1`) % 150),
        },
        {
          author: h2,
          text: isDeficit
            ? `안정 계약 갔으면 깔끔했을 텐데 욕심이 화를 불렀네 ㅋㅋ`
            : `시즌 중에 바로 뿌리지 않고 오프시즌에 정산되는 구조라 더 기대됨`,
          likes: 112 + (stableHash(`${genKey}-cml2`) % 95),
        },
        {
          author: h3,
          text: isDeficit
            ? `그래도 리그·챔스 상금으로 메꿀 수 있음! 경기력에 집중하자`
            : `이번 시즌 티켓 수익이랑 합치면 여름 시장 제대로 흔들겠다 ㄹㅇ`,
          likes: 76 + (stableHash(`${genKey}-cml3`) % 65),
          isReply: true,
        },
      ],
    });

    const comPool = isDeficit
      ? COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-def-'))
      : isScandal
        ? COMMERCIAL_EVENT_TEMPLATES.filter((t) => t.id.startsWith('com-scan-'))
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
              `🚨 "철의 포백 수비라인이 무너졌다"… ${userClubName}, 수비 핵심 줄이탈에 서포터즈 분노`,
              `💔 수비 뼈대 통째로 해체한 ${userClubName}, 팬심 냉각 속 홈 예매율 하락세`,
            ],
            `${genKey}-exdf`,
          )
        : line === 'FW'
          ? pick(
              [
                `🚨 "${userClubName} 환상의 공격 라인 해체"… 팬들 '팀의 상징을 버렸다' 직격탄`,
                `💔 간판 공격진 연쇄 이탈에 관중석 싸늘… ${userClubName} 티켓 흥행 적신호`,
              ],
              `${genKey}-exfw`,
            )
          : line === 'MF'
            ? `🚨 "중원 심장부가 통째로 사라졌다"… ${userClubName} 주축 연쇄 방출에 팬들 등 돌려`
            : seasonTurnoverCount >= 5
              ? pick(
                  [
                    `🚨 "얼굴도 못 외우겠다"… 시즌 ${seasonTurnoverCount}명 갈아엎은 ${userClubName}, 정체성 실종·관중 이탈`,
                    `💔 이적 회전목마에 지친 팬들… ${userClubName} 원년 멤버 이탈 속 홈 관중석 빈자리`,
                  ],
                  `${genKey}-exch`,
                )
              : `🚨 "팀의 핵심을 버렸다"… ${departedNamesStr || '원년 주축'} 연쇄 이탈에 ${userClubName} 팬심 급랭`;

    newItems.push({
      id: `${genKey}-squad-exodus`,
      round,
      competition,
      category: 'media',
      sourceLabel: `${outlet} · 서포터즈 리포트`,
      priority: 93,
      topicKey: `squad-exodus-${line ?? 'churn'}-${departedCorePlayers.length}`,
      headline: exodusHeadline,
      body: `${departedNamesStr ? `${josa(departedNamesStr, '을/를')} 비롯한 ` : ''}기존 주축 선수들의 연쇄 이탈과 잦은 스쿼드 개편으로 오랜 팬들의 유대감이 흔들리고 있습니다. ${matchdayBreakdown.squadIdentityPenaltyReason ?? '매치데이 티켓 수익 하락이 불가피한 상황입니다.'}`,
      spoilerTag: `팬심 이탈 · 티켓 ${matchdayBreakdown.squadIdentityPenaltyM}M`,
      visualMeta: {
        kind: 'crisis_press',
        leftColor: userClubPrimaryColor,
        playerName: departedCorePlayers[departedCorePlayers.length - 1]?.name ?? userClubName,
        playerSeed: `exodus-${round}`,
        badgeText: `💔 팬심 이탈 · 티켓 ${matchdayBreakdown.squadIdentityPenaltyM}M`,
      },
      comments: [
        {
          author: h1,
          text:
            line === 'DF'
              ? `철의 포백 수비라인 해체된 날 내 마음도 같이 무너졌다 ㅠㅠ`
              : line === 'FW'
                ? `환상의 공격진 보는 맛에 직관 다녔는데 이걸 찢어놓네 진짜…`
                : `등번호 마킹해놓은 유니폼만 벌써 세 벌째 휴지조각 됐다고!!`,
          likes: 218 + (stableHash(`${genKey}-exl1`) % 180),
        },
        {
          author: h2,
          text: `보강도 좋지만 팀 뼈대는 남겨놔야 팬들이 정을 붙이지 너무 갈아엎었음`,
          likes: 146 + (stableHash(`${genKey}-exl2`) % 120),
        },
        {
          author: h3,
          text: `남은 프랜차이즈 주축이랑 성골 유스라도 끝까지 지켜서 근본 되살리자`,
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
      (isHome && uGoals - oGoals >= 3 && matchdayBreakdown.goalsPerMatch >= 2.0);
    const isTicketSlump =
      !isTicketBoom &&
      matchdayBreakdown.squadIdentityPenaltyM === 0 &&
      (matchdayBreakdown.fanSentiment === 'boycott' ||
        (matchdayBreakdown.fanSentiment === 'restless' && uGoals <= 1 && oGoals > uGoals));

    if (isTicketBoom) {
      const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tkb`, 3);
      const starName = ourTopScorer?.p.name ?? momPlayerObj?.name ?? '에이스';
      const boomHeadlines = [
        `🎟️ "${matchdayBreakdown.selloutCount}경기 매진 행렬" ${userClubName} 홈 구장 암표값 폭등… 직관 전쟁 점화`,
        `🔥 유럽 최고 '직관 맛집' ${userClubName}, 화끈한 화력(경기당 ${matchdayBreakdown.goalsPerMatch.toFixed(1)}골)에 관중석 열광`,
        `⭐ ${starName} 유니폼·홈 티켓 매출 구단 신기록! ${userClubName} 흥행 수익 가파른 상승세`,
      ];
      newItems.push({
        id: `${genKey}-ticket-boom`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 흥행 포커스`,
        priority: 85,
        topicKey: 'ticket-boom',
        headline: pick(boomHeadlines, `${genKey}-tkbh`),
        body: `평균 관중률 ${matchdayBreakdown.avgAttendancePct}%·매진 ${matchdayBreakdown.selloutCount}회를 기록 중인 ${userClubName}의 홈 구장이 연일 뜨겁습니다. 현재 추세라면 시즌 종료 후 약 €${matchdayBreakdown.totalMatchdayRevenueM}M 규모의 티켓 흥행 수익이 오프시즌 자금에 합산될 전망입니다.`,
        spoilerTag: `예상 티켓 수익 €${matchdayBreakdown.totalMatchdayRevenueM}M · 관중률 ${matchdayBreakdown.avgAttendancePct}%`,
        visualMeta: {
          kind: 'stadium_sellout',
          leftColor: userClubPrimaryColor,
          playerName: starName,
          playerSeed: ourTopScorer?.p.id ?? 'tk-star',
          badgeText: `🎟️ 매진 ${matchdayBreakdown.selloutCount}회 · 예상 €${matchdayBreakdown.totalMatchdayRevenueM}M`,
        },
        comments: [
          {
            author: h1,
            text: `직관 표 구하기가 별 따기네 ㅠㅠ 암표값 보니까 정가 3배더라`,
            likes: 172 + (stableHash(`${genKey}-tbl1`) % 130),
          },
          {
            author: h2,
            text: `화끈하게 골 많이 넣고 빅매치 이기니까 관중석 꽉 차는 거 당연하지 ㅋㅋ`,
            likes: 118 + (stableHash(`${genKey}-tbl2`) % 90),
          },
          {
            author: h3,
            text: `매치데이 수익 든든하게 모아서 여름에 핵심 선수들 꼭 재계약하자!`,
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
          selloutStreak: Math.max(3, matchdayBreakdown.currentSelloutStreak),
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
            `📉 관중석 군데군데 빈자리… ${userClubName} 빈공·부진 속 팬들 "티켓값 아깝다" 아우성`,
            `❄️ 식어버린 홈 구장 열기… ${userClubName} 평균 관중률 ${matchdayBreakdown.avgAttendancePct}%로 하락`,
          ],
          `${genKey}-tksh`,
        ),
        body: `최근 답답한 공격력과 승점 부진이 겹치면서 홈 구장 예매 열기가 눈에 띄게 식었습니다. 화끈한 반등과 빅매치 승리가 나와야 시즌 티켓 흥행 수익을 끌어올릴 수 있습니다.`,
        spoilerTag: `관중률 ${matchdayBreakdown.avgAttendancePct}% · 반등 필요`,
        visualMeta: {
          kind: 'crisis_press',
          leftColor: userClubPrimaryColor,
          playerName: userClubName,
          playerSeed: `tks-${round}`,
          badgeText: `📉 관중률 ${matchdayBreakdown.avgAttendancePct}% · 흥행 부진`,
        },
        comments: [
          {
            author: h1,
            text: `돈 내고 직관 갔는데 골 한 번 못 보고 오면 다음 경기 누가 가냐고 ㅠㅠ`,
            likes: 124 + (stableHash(`${genKey}-tsl1`) % 95),
          },
          {
            author: h2,
            text: `연승 한 번만 타면 금방 다시 꽉 찰 팬들임. 다음 홈 경기 꼭 잡자`,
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

  // 8) Aging veteran stamina / youth coin talk
  const agingVet = validSquad.find((p) => !p.isLegend && getPlayerAge(p) >= 33);
  if (agingVet) {
    secondaryCandidates.push({
      topicKey: `vet-${agingVet.id}`,
      pool: [TRAINING_AND_VET_TEMPLATES[2]],
      ctx: {
        ...baseCtx,
        player: agingVet.name,
        playerAge: getPlayerAge(agingVet),
        playerOvr: agingVet.ovr,
      },
      weight: 66,
    });
  }

  // Prioritize candidates whose topicKey has NOT appeared in the last 4 rounds!
  const rankedSecondary = secondaryCandidates
    .map((cand) => ({
      ...cand,
      effectiveWeight:
        cand.weight +
        (recentPostTopicKeys.has(cand.topicKey) ? -60 : 25) +
        (stableHash(`${genKey}-${cand.topicKey}`) % 18),
    }))
    .sort((a, b) => b.effectiveWeight - a.effectiveWeight);

  const targetSecondaryCount = newPosts.length >= 2 ? 1 : 2;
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
  // v12.4.0: Pre-Seeded Transfer Market Rumors (100% synced with actual listings),
  // Academy Supernova Breakthroughs, Youth Call-Up Debuts, Loans & Big Cash Sales
  // ═══════════════════════════════════════════════════════════════════════════
  const existingTopicKeys = new Set(
    existingItems.map((it) => it.topicKey).filter((k): k is string => Boolean(k)),
  );
  const existingPostKeys = new Set(
    existingPosts.map((p) => p.topicKey).filter((k): k is string => Boolean(k)),
  );
  const leagueMedia = MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl;

  if (competition === 'league' && upcomingTransferHints) {
    const { windowType, targetWindowRound, seededBargains, seededMegaOffer } =
      upcomingTransferHints;
    const isPreWindow =
      round >= Math.max(1, targetWindowRound - 5) && round < targetWindowRound;

    if (isPreWindow) {
      const winKo = windowType === 'winter' ? '겨울' : '여름';
      // Pick 1 unpublished bargain hint per round so rumors drip naturally across 14~18R / 33~37R
      const nextBargain = seededBargains.find(
        (b) => !existingTopicKeys.has(`hint-bargain-${windowType}-${b.playerId}`),
      );
      if (nextBargain) {
        const topicKey = `hint-bargain-${windowType}-${nextBargain.playerId}`;
        const isUnhappy = nextBargain.hintKind === 'unhappy_playtime';
        const headline = isUnhappy
          ? `⚡ ${nextBargain.clubName} 라커룸 불화설… ${nextBargain.playerName}, 출전 시간 불만으로 ${winKo} 이적 요청 유력`
          : `📉 ${nextBargain.playerName} 극심한 부진, 구단 내부 '헐값 매각(바겐세일)' 검토`;
        const body = isUnhappy
          ? `${nextBargain.clubName} 내부 소식통에 따르면 ${nextBargain.playerName}(OVR ${nextBargain.ovr})${josaOf(nextBargain.playerName, '이/가')} 최근 출전 시간 문제로 코칭스태프와 갈등을 빚고 있습니다. 다가오는 ${targetWindowRound}R ${winKo} 이적시장에서 시장가 대비 대폭 할인된 바겐세일 매물로 풀릴 가능성이 매우 높습니다.`
          : `최근 경기력 난조를 겪고 있는 ${nextBargain.clubName}의 ${nextBargain.playerName}(OVR ${nextBargain.ovr})에 대해 구단 수뇌부가 ${targetWindowRound}R ${winKo} 시장에서 약 ${nextBargain.discountPct}% 할인된 조건으로 헐값 매각(바겐세일)을 검토 중이라는 보도가 나왔습니다.`;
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
          spoilerTag: `${targetWindowRound}R ${winKo} 바겐세일 예고`,
          visualMeta: {
            kind: 'transfer_war_hijack',
            playerName: nextBargain.playerName,
            playerOvr: nextBargain.ovr,
            playerPosition: nextBargain.position,
            leftLabel: nextBargain.clubName,
            badgeText: `-${nextBargain.discountPct}% 바겐세일`,
          },
          comments: [
            {
              author: ch1,
              text: `${nextBargain.playerName} 바겐세일 뜨면 무조건 노려봐야지 ㅋㅋㅋ 20~30% 할인 실화냐`,
              likes: 164 + (stableHash(`${genKey}-hb1`) % 95),
            },
            {
              author: ch2,
              text: `초기 사기 좀 깎여서 와도 OVR ${nextBargain.ovr}이면 가성비 미쳤음`,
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
              ? `[속보] ${nextBargain.clubName} ${nextBargain.playerName} 불화설 터짐 ㅋㅋ ${winKo} 헐값 각`
              : `${nextBargain.playerName} 폼 개박살나서 구단에서 바겐세일 던진다는데`,
            author: ch3,
            body: `현지 유력 기자들 줄줄이 보도 중. ${targetWindowRound}R ${winKo} 시장 열리면 ${nextBargain.clubName}에서 ${nextBargain.playerName} 싸게 풀릴 듯. 우리 팀 총알 아껴뒀다 주워먹으면 꿀영입 아니냐?`,
            views: 4210 + (stableHash(`${genKey}-hbv`) % 2800),
            upvotes: 245 + (stableHash(`${genKey}-hbu`) % 160),
            downvotes: 11 + (stableHash(`${genKey}-hbd`) % 24),
            topicKey,
            comments: [
              {
                author: ch1,
                text: `예산 확인하고 바로 찜해둔다 ㅋㅋㅋ`,
                likes: 128 + (stableHash(`${genKey}-hbc1`) % 60),
              },
              {
                author: ch2,
                text: `실제로 ${targetWindowRound}R 특집 탭에 뜨면 바로 긁는다`,
                likes: 88 + (stableHash(`${genKey}-hbc2`) % 45),
              },
            ],
          });
        }
      }

      // Big-club scout rumor for our team's ace (published 2~3 rounds before window)
      if (
        seededMegaOffer &&
        round >= Math.max(1, targetWindowRound - 3) &&
        !existingTopicKeys.has(`hint-mega-${windowType}-${seededMegaOffer.targetPlayerId}`)
      ) {
        const topicKey = `hint-mega-${windowType}-${seededMegaOffer.targetPlayerId}`;
        const [mh1, mh2, mh3] = pickDistinctHandles(`${genKey}-${topicKey}`, 3);
        newItems.push({
          id: `${genKey}-${topicKey}`,
          round,
          competition,
          category: 'transfer_spoiler',
          sourceLabel: leagueMedia[1] ?? '잉글리시 풋볼 위클리',
          headline: `👀 ${seededMegaOffer.buyingClubName} 스카우터, ${userClubName} 경기장 직접 참관… ${seededMegaOffer.targetPlayerName}에 거액 현금 오퍼 준비설`,
          body: `${seededMegaOffer.buyingClubName} 수석 스카우터진이 최근 ${userClubName}의 경기를 현장에서 면밀히 관찰했습니다. 다가오는 ${targetWindowRound}R ${winKo} 이적시장에서 ${seededMegaOffer.targetPlayerName}(OVR ${seededMegaOffer.targetOvr})${josaOf(seededMegaOffer.targetPlayerName, '을/를')} 향해 시장가 대비 +${seededMegaOffer.premiumPct}% 수준의 거액 현금 오퍼를 공식 제시할 준비를 마쳤다는 전언입니다.`,
          priority: 95,
          topicKey,
          spoilerTag: `${targetWindowRound}R 빅클럽 거액 오퍼 예고`,
          visualMeta: {
            kind: 'transfer_here_we_go',
            playerName: seededMegaOffer.targetPlayerName,
            playerOvr: seededMegaOffer.targetOvr,
            playerPosition: seededMegaOffer.targetPosition,
            leftLabel: userClubName,
            rightLabel: seededMegaOffer.buyingClubName,
            badgeText: `+${seededMegaOffer.premiumPct}% 오퍼 준비`,
          },
          comments: [
            {
              author: mh1,
              text: `와 ${seededMegaOffer.buyingClubName}에서 ${seededMegaOffer.targetPlayerName} 노리네;; 프리미엄 +${seededMegaOffer.premiumPct}%면 팔고 스쿼드 갈아엎을까 고민된다`,
              likes: 205 + (stableHash(`${genKey}-hm1`) % 110),
            },
            {
              author: mh2,
              text: `핵심 에이스 절대 지키자 vs 거액 챙겨서 2명 영입하자 개고민이네 ㅋㅋ`,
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
            title: `${seededMegaOffer.buyingClubName} 스카우터 우리 홈구장 직관 떴다 ㄷㄷ (${seededMegaOffer.targetPlayerName} 타겟)`,
            author: mh3,
            body: `중계 화면에 ${seededMegaOffer.buyingClubName} 단장이랑 스카우터 잡힘. ${targetWindowRound}R 열리자마자 ${seededMegaOffer.targetPlayerName}한테 거액 현금 오퍼 날린다는데 다들 팔 거임 지킬 거임?`,
            views: 5340 + (stableHash(`${genKey}-hmv`) % 3100),
            upvotes: 312 + (stableHash(`${genKey}-hmu`) % 190),
            downvotes: 14 + (stableHash(`${genKey}-hmd`) % 28),
            topicKey,
            comments: [
              {
                author: mh1,
                text: `금액 보고 결정하자 +${seededMegaOffer.premiumPct}% 프리미엄이면 진짜 혹하긴 함`,
                likes: 152 + (stableHash(`${genKey}-hmc1`) % 75),
              },
              {
                author: mh2,
                text: `우리 팀 에이스를 어딜 감히 ㅋㅋㅋ 무조건 잔류다`,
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
      headline: `🌟 아카데미 초신성 급부상! 미콜업 유스 ${freshBreakthrough.playerName}, 유스 리그 폭격하며 OVR 대폭 상승`,
      body: `${userClubName} 유스 아카데미에 잔류 중이던 ${freshBreakthrough.playerName}(${freshBreakthrough.position})${josaOf(freshBreakthrough.playerName, '이/가')} 유스 리그를 완전히 평정하며 OVR ${freshBreakthrough.oldOvr} → ${freshBreakthrough.newOvr}(+${freshBreakthrough.ovrDelta})로 폭풍 성장했습니다. 지금 당장 €0 무료로 1군 콜업해 즉시 적응시킬 수 있습니다.`,
      priority: 96,
      topicKey,
      spoilerTag: `아카데미 급부상 +${freshBreakthrough.ovrDelta} OVR`,
      visualMeta: {
        kind: 'wonderkid_rising',
        playerName: freshBreakthrough.playerName,
        playerOvr: freshBreakthrough.newOvr,
        ovrBefore: freshBreakthrough.oldOvr,
        playerPosition: freshBreakthrough.position,
        leftLabel: userClubName,
        badgeText: `+${freshBreakthrough.ovrDelta} 초신성`,
      },
      comments: [
        {
          author: bh1,
          text: `미친 ㅋㅋ 아카데미에 묵혀뒀더니 초신성으로 터졌네 당장 1군 콜업해라`,
          likes: 224 + (stableHash(`${genKey}-ab1`) % 110),
        },
        {
          author: bh2,
          text: `성골 유스라 적응기 0에 훈련 +30%까지 붙잖아 대박났다`,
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
        title: `야 우리 아카데미에 괴물 떴다 ㄷㄷ ${freshBreakthrough.playerName} +${freshBreakthrough.ovrDelta} 급부상!`,
        author: bh3,
        body: `유스 리그 혼자 씹어먹고 OVR ${freshBreakthrough.oldOvr}에서 ${josa(freshBreakthrough.newOvr, '으로/로')} 바로 뛰었음 ㅋㅋ 무료 콜업해서 바로 주전/로테이션 돌려도 되겠는데?`,
        views: 4920 + (stableHash(`${genKey}-abv`) % 2600),
        upvotes: 342 + (stableHash(`${genKey}-abu`) % 180),
        downvotes: 6 + (stableHash(`${genKey}-abd`) % 14),
        topicKey,
        comments: [
          {
            author: bh1,
            text: `이게 진짜 성골 로망이지 ㅠㅠ 바로 훈련장 박자`,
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
        competition,
        category: 'training',
        sourceLabel: leagueMedia[2] ?? '킥오프 리포트',
        headline: `🌱 성골 유스 ${cue.playerName} 1군 콜업 데뷔… ${userClubName} 아카데미의 새 희망`,
        body: `${josa(userClubName, '이/가')} 구단 아카데미 출신 ${cue.playerName}(${cue.position} · OVR ${cue.ovr})${josaOf(cue.playerName, '을/를')} 1군 스쿼드로 전격 콜업했습니다. 성골 유스 특전으로 적응기 없이 즉시 경기에 투입될 수 있으며, 훈련장 집중 육성 효율도 +30% 높아집니다.`,
        priority: 88,
        topicKey,
        visualMeta: {
          kind: 'youth_debut_tunnel',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          badgeText: '성골 1군 콜업',
        },
        comments: [
          {
            author: ch1,
            text: `드디어 성골 ${cue.playerName} 1군 콜업! 훈련장 가속 붙여서 각성까지 가보자`,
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
          title: `성골 유스 ${cue.playerName} 1군 콜업 오피셜 떴다`,
          author: ch3,
          body: `이적료 €0에 적응기도 없고 재계약 연봉 인상도 면제라 개꿀. 훈련장 꽂아두고 키워보자`,
          views: 3120 + (stableHash(`${genKey}-ycv`) % 1800),
          upvotes: 194 + (stableHash(`${genKey}-ycu`) % 110),
          downvotes: 8,
          topicKey,
          comments: [{ author: ch2, text: `성골이 터져줘야 진짜 근본 팀이지`, likes: 92 }],
        });
      }
    } else if (cue.kind === 'loan_in') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `🤝 6개월 단기 임대 영입! ${userClubName}, ${cue.playerName}(OVR ${cue.ovr}) 합류 확정`,
        body: `${josa(userClubName, '이/가')} ${cue.clubName ?? '유럽 명문'}으로부터 ${josa(cue.playerName, '을/를')} 임대료 €${cue.feeM ?? 8}M에 6개월 단기 임대 영입했습니다. 적은 비용으로 후반기 승부처와 토너먼트에 즉각적인 전력 보강을 이뤘습니다.`,
        priority: 89,
        topicKey,
        visualMeta: {
          kind: 'transfer_here_we_go',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? '유럽 명문',
          rightLabel: userClubName,
          badgeText: `임대 €${cue.feeM ?? 8}M`,
        },
        comments: [
          {
            author: ch1,
            text: `임대료 €${cue.feeM ?? 8}M에 OVR ${cue.ovr} 6개월 임대면 후반기 치트키네 ㅋㅋ`,
            likes: 152 + (stableHash(`${genKey}-ln1`) % 75),
          },
        ],
      });
    } else if (cue.kind === 'big_cash_sale') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[1] ?? '잉글리시 풋볼 위클리',
        headline: `💸 거액 현금 매각! ${userClubName}, ${cue.playerName} ${josa(cue.clubName ?? '유럽 빅클럽', '으로/로')} €${cue.feeM ?? 45}M 이적 합의`,
        body: `${josa(userClubName, '이/가')} ${cue.playerName}(OVR ${cue.ovr})${josaOf(cue.playerName, '을/를')} ${cue.clubName ?? '타 구단'}에 현금 €${cue.feeM ?? 45}M으로 매각하며 막대한 이적 자금을 확보했습니다. 확보된 실탄이 어떤 대형 보강으로 이어질지 팬들의 이목이 집중되고 있습니다.`,
        priority: 91,
        topicKey,
        visualMeta: {
          kind: 'commercial_deal',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          rightLabel: cue.clubName ?? '유럽 빅클럽',
          badgeText: `€${cue.feeM ?? 45}M 매각`,
        },
        comments: [
          {
            author: ch1,
            text: `€${cue.feeM ?? 45}M 현금 꽂혔다 ㄷㄷ 이 돈으로 대체자 누구 데려올지 기대됨`,
            likes: 184 + (stableHash(`${genKey}-cs1`) % 90),
          },
        ],
      });
    } else if (cue.kind === 'youth_match_growth') {
      const prevOvr = cue.oldOvr ?? Math.max(70, cue.ovr - 1);
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'training',
        sourceLabel: leagueMedia[2] ?? '킥오프 리포트',
        headline: `🌱 성골 유스 ${cue.playerName}, 실전 경험을 쌓으며 기량 급성장 (OVR ${prevOvr} → ${cue.ovr})`,
        body: `${userClubName} 1군 무대에서 꾸준히 출전 기회를 받은 성골 유스 ${cue.playerName}(${cue.position})${josaOf(cue.playerName, '이/가')} 실전 감각을 끌어올리며 OVR ${prevOvr}에서 ${josa(cue.ovr, '으로/로')} 즉시 성장했습니다. 각성과 별개로 실전 출전 경험이 쌓일수록 추가 도약이 기대됩니다.`,
        priority: 90,
        topicKey,
        visualMeta: {
          kind: 'wonderkid_rising',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          ovrBefore: prevOvr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          badgeText: `실전 성장 OVR ${cue.ovr}`,
        },
        comments: [
          {
            author: ch1,
            text: `성골 유스 계속 뛰게 해주니까 진짜로 OVR 바로바로 오르네 ㅋㅋㅋ 육성 맛 지린다`,
            likes: 146 + (stableHash(`${genKey}-ymg1`) % 78),
          },
        ],
      });
    } else if (cue.kind === 'role_playstyle_unlock') {
      const styleLabel = cue.reason ?? '신규 플레이스타일';
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'training',
        sourceLabel: leagueMedia[0] ?? 'Tactics Weekly',
        headline: `✨ ${cue.playerName}, 실전 전술 역할 완벽 소화로 「${styleLabel}」 스타일 영구 해금!`,
        body: `${userClubName}의 ${cue.playerName}(${cue.position} · OVR ${cue.ovr})${josaOf(cue.playerName, '이/가')} 감독이 부여한 전술 역할을 꾸준히 고평점으로 수행한 끝에 「${styleLabel}」 플레이스타일을 영구 습득했습니다. 향후 역할 적합도와 팀 전술 완성도가 한 단계 도약할 전망입니다.`,
        priority: 94,
        topicKey,
        visualMeta: {
          kind: 'wonderkid_rising',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          badgeText: `${styleLabel} 해금`,
        },
        comments: [
          {
            author: ch1,
            text: `${cue.playerName} 진짜 역할 딱 맞게 굴리니까 ${styleLabel} 스타일을 새로 뚫어버리네 ㄷㄷ 감독 육성력 미쳤다`,
            likes: 192 + (stableHash(`${genKey}-rps1`) % 95),
          },
        ],
      });
    } else if (cue.kind === 'monthly_potm') {
      const isUserWinner = cue.clubName === userClubName;
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'media',
        sourceLabel: leagueMedia[0] ?? 'League Official',
        headline: isUserWinner
          ? `🏆 [이달의 선수] ${cue.playerName}(${userClubName}), 압도적 활약으로 POTM 수상! 3경기 핫스트릭 점화`
          : `🏆 [이달의 선수] ${cue.clubName ?? '리그'} ${cue.playerName}, 직전 6라운드 POTM 영예`,
        body: isUserWinner
          ? `${cue.reason ?? `${userClubName}의 ${josa(cue.playerName, '이/가')} 직전 6라운드 최고 활약을 펼치며 이달의 선수(POTM)로 선정됐습니다.`} 수상 효과로 향후 3경기 동안 실효 OVR +1 핫스트릭이 발동합니다.`
          : `${cue.reason ?? `${cue.clubName ?? '리그'} 소속 ${josa(cue.playerName, '이/가')} 직전 6라운드 최고의 선수로 꼽혔습니다.`}`,
        priority: isUserWinner ? 95 : 84,
        topicKey,
        visualMeta: {
          kind: 'awards_gala',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? userClubName,
          badgeText: isUserWinner ? 'POTM · +1 핫스트릭' : '이달의 선수',
        },
        comments: [
          {
            author: ch1,
            text: isUserWinner
              ? `${cue.playerName} 이번 달 진짜 폼 미쳤었음 ㅋㅋㅋ POTM 3경기 핫스트릭까지 받네`
              : `${cue.clubName ?? '저 팀'} ${cue.playerName} 최근 6경기 스탯 보면 인정할 수밖에 없네`,
            likes: 175 + (stableHash(`${genKey}-potm1`) % 90),
          },
        ],
      });
    } else if (cue.kind === 'monthly_motm') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'media',
        sourceLabel: leagueMedia[1] ?? leagueMedia[0] ?? 'League Official',
        headline: `👔 [이달의 감독] ${cue.playerName} 감독(${userClubName}), 6라운드 최다 승점으로 MOTM 수상!`,
        body: `${cue.reason ?? `${josa(userClubName, '을/를')} 이끄는 ${cue.playerName} 감독이 직전 6라운드 최고의 지도자로 선정됐습니다.`} 구단 라커룸 분위기가 고조되며 팀 사기가 +1 상승했습니다.`,
        priority: 93,
        topicKey,
        visualMeta: {
          kind: 'awards_gala',
          leftLabel: userClubName,
          badgeText: '이달의 감독 · 사기 +1',
        },
        comments: [
          {
            author: ch1,
            text: `우리 감독님 이달의 감독 수상 ㄷㄷ 최근 6경기 경기력 진짜 탄탄했다`,
            likes: 162 + (stableHash(`${genKey}-motm1`) % 82),
          },
        ],
      });
    } else if (cue.kind === 'big_match_spotlight') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'tactics',
        sourceLabel: leagueMedia[0] ?? 'Matchday Focus',
        headline: `${cue.reason ?? `${userClubName} 빅매치 스포트라이트 격돌 완료`}`,
        body: `${josa(userClubName, '와/과')} ${cue.clubName ?? '상대 팀'}의 빅매치에서 펼쳐진 전술 승부수와 주요 서사 결과입니다. ${cue.reason ?? ''}`,
        priority: 90,
        topicKey,
        visualMeta: {
          kind: 'tactical_bigmatch',
          leftLabel: userClubName,
          rightLabel: cue.clubName ?? '상대 팀',
          badgeText: '빅매치 리포트',
        },
        comments: [
          {
            author: ch1,
            text: `빅매치 승부수 진짜 쫄깃했다 ㅋㅋㅋ 이런 경기가 시즌 맛이지`,
            likes: 148 + (stableHash(`${genKey}-bms1`) % 74),
          },
        ],
      });
    } else if (cue.kind === 'fa_drama_released') {
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `🔥 [오피셜] ${cue.clubName ?? '유럽 빅클럽'}, ${cue.playerName}(OVR ${cue.ovr}) 상호 계약 해지… 상시 FA 시장 긴급 합류!`,
        body: `${josa(cue.clubName ?? '유럽 빅클럽', '와/과')} ${cue.playerName}(${cue.position} · OVR ${cue.ovr})${josaOf(cue.playerName, '이/가')} 결국 상호 합의 하에 계약을 해지했습니다. 이적료 €0(계약금 €${cue.feeM ?? 18}M · 초기 사기 -2) 조건으로 상시 FA 시장 최상단에 등록됐으며, 몇 라운드 내 타 빅클럽이 채갈 수 있어 빠른 결단이 필요합니다.`,
        priority: 96,
        topicKey,
        spoilerTag: `FA 시장 긴급 매물 · €0 이적료`,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: cue.clubName ?? '유럽 빅클럽',
          rightLabel: '자유계약(FA)',
          badgeText: `계약 해지 FA`,
        },
        comments: [
          {
            author: ch1,
            text: `미쳤다 진짜 풀렸네!! ${cue.playerName} OVR ${josa(cue.ovr, '을/를')} 이적료 0원으로 FA 영입할 기회 실화냐`,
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
          title: `[오피셜] ${cue.playerName}(OVR ${cue.ovr}) 결국 ${josa(cue.clubName ?? '빅클럽', '와/과')} 계약 해지 -> FA 시장 떴다!!`,
          author: ch3,
          body: `며칠 전부터 불화설 돌더니 진짜 상호 해지 엔딩 남 ㄷㄷ 지금 상시 FA 시장 맨 위에 올라와 있음. 계약금 €${cue.feeM ?? 18}M에 이적료 0원인데 4~5R 안에 안 데려가면 다른 빅클럽이 채갈 듯.`,
          views: 6420 + (stableHash(`${genKey}-fdrv`) % 3100),
          upvotes: 412 + (stableHash(`${genKey}-fdru`) % 200),
          downvotes: 9,
          topicKey,
          comments: [
            {
              author: ch2,
              text: `FA 영입 기회 아껴둔 보람이 있네 바로 계약서 들고 뛰어간다`,
              likes: 196 + (stableHash(`${genKey}-fdrc1`) % 85),
            },
          ],
        });
      }
    } else if (cue.kind === 'hijack_stolen') {
      const rivalName = cue.clubName ?? '유럽 빅클럽';
      const feeLabel = cue.feeM ? `€${cue.feeM}M` : '상향 금액';
      newItems.push({
        id: `${genKey}-${topicKey}`,
        round: cue.round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: leagueMedia[0] ?? '프리미어 데일리',
        headline: `⚡ [속보] 막판 하이재킹! ${rivalName}, ${userClubName} 타깃 ${cue.playerName}(OVR ${cue.ovr}) 가로채기 성공`,
        body: `${josa(userClubName, '이/가')} 영입 합의를 눈앞에 뒀던 ${cue.playerName}(${cue.position} · OVR ${cue.ovr}) 영입전에 ${josa(rivalName, '이/가')} 막판 ${feeLabel} 상향 오퍼로 뛰어들어 끝내 선수를 품었습니다. ${cue.reason ?? '치열한 경쟁 끝에 이적시장 최대 반전이 연출됐습니다.'}`,
        priority: 94,
        topicKey,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: cue.playerName,
          playerOvr: cue.ovr,
          playerPosition: cue.position,
          leftLabel: userClubName,
          rightLabel: rivalName,
          badgeText: `하이재킹 ${feeLabel}`,
        },
        comments: [
          {
            author: ch1,
            text: `아 ${cue.playerName} 거의 다 잡았는데 ${josa(rivalName, '이/가')} 막판에 돈 얹어서 채가네 ㅠㅠ`,
            likes: 218 + (stableHash(`${genKey}-hj1`) % 95),
          },
          {
            author: ch2,
            text: `그래도 무리해서 바가지 안 쓰고 예산 아낀 게 나을 수도 있음. 플랜 B 노려보자`,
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
          title: `⚡ [속보] ${rivalName}, ${cue.playerName}(OVR ${cue.ovr}) 막판 하이재킹 오피셜 떴다`,
          author: ch3,
          body: `우리 팀이 거의 합의 직전까지 갔던 ${josa(cue.playerName, '을/를')} ${josa(rivalName, '이/가')} 총액 ${josa(feeLabel, '으로/로')} 가로채감. 이적시장 진짜 피 튀기네 ㅋㅋ`,
          views: 5340 + (stableHash(`${genKey}-hjv`) % 2400),
          upvotes: 312 + (stableHash(`${genKey}-hju`) % 160),
          downvotes: 14,
          topicKey,
          comments: [
            {
              author: ch1,
              text: `다음에 리그나 챔스에서 만나면 제대로 설욕하자`,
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
        headline: `🔥 [속보] ${ev.originClubName} 라커룸 대형 충돌! ${ev.playerName}(OVR ${ev.ovr}), 감독과 갈등 끝 상호 계약 해지 수순… 조만간 FA 시장 매물로 풀릴 전망`,
        body: `${ev.originClubName} 라커룸에서 대형 불화가 터졌습니다. 핵심 전력 ${ev.playerName}(${ev.position} · OVR ${ev.ovr})${josaOf(ev.playerName, '이/가')} 감독과의 심각한 갈등 끝에 상호 계약 해지 절차에 돌입했으며, 약 ${roundsLeft}라운드 뒤(${ev.releaseRound}R 무렵) 상시 FA 시장에 이적료 €0(예상 계약금 €${ev.signingBonusM}M) 매물로 깜짝 등장할 전망입니다. FA 영입 한도와 예산을 미리 아껴둘 절호의 타이밍입니다.`,
        priority: 97,
        topicKey,
        spoilerTag: `${ev.releaseRound}R 대형 FA 예고`,
        visualMeta: {
          kind: 'transfer_war_hijack',
          playerName: ev.playerName,
          playerOvr: ev.ovr,
          playerPosition: ev.position,
          leftLabel: ev.originClubName,
          rightLabel: 'FA 임박',
          badgeText: `불화 · 계약 해지 임박`,
        },
        comments: [
          {
            author: dh1,
            text: `와 ${ev.originClubName} 라커룸 터졌네;; ${ev.playerName} OVR ${josa(ev.ovr, '이/가')} FA로 풀린다고? FA 횟수랑 계약금 아껴둬야겠다`,
            likes: 274 + (stableHash(`${genKey}-fdrn1`) % 130),
          },
          {
            author: dh2,
            text: `${ev.releaseRound}R쯤 풀린다니 딱 €${ev.signingBonusM}M 맞춰서 총알 장전해둔다 ㅋㅋㅋ`,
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
          title: `🔥 [속보] ${ev.originClubName} 라커룸 초토화… ${ev.playerName}(OVR ${ev.ovr}) 상호 계약 해지 임박!`,
          author: dh3,
          body: `유력지 전부 속보 뜸. ${ev.originClubName} 감독이랑 대판 싸우고 상호 계약 해지 수순이라는데, ${roundsLeft}라운드 뒤(${ev.releaseRound}R)쯤 상시 FA 시장에 뜰 가능성 100%라고 함. 예상 계약금 €${ev.signingBonusM}M 정도라니 FA 슬롯 미리 아껴둬라!`,
          views: 6850 + (stableHash(`${genKey}-fdrnv`) % 3400),
          upvotes: 458 + (stableHash(`${genKey}-fdrnu`) % 220),
          downvotes: 11 + (stableHash(`${genKey}-fdrnd`) % 18),
          topicKey,
          comments: [
            {
              author: dh1,
              text: `이건 무조건 존버해서 주워먹어야지 ㅋㅋㅋ OVR ${ev.ovr} 주전급이 이적료 0원`,
              likes: 218 + (stableHash(`${genKey}-fdrnc1`) % 90),
            },
            {
              author: dh2,
              text: `FA 한도 미리 다 써버린 사람들 오열 중 ㅠㅠ`,
              likes: 147 + (stableHash(`${genKey}-fdrnc2`) % 70),
            },
          ],
        });
      }
    }
  }

  // Sort this round's news by priority descending so the biggest story leads at the very top
  const sortedNewItems = [...newItems]
    .sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50))
    .slice(0, 4);

  const mergedItems = [...sortedNewItems, ...existingItems].slice(0, MAX_STORED_NEWS_ITEMS);
  const mergedPosts = [...newPosts.slice(0, 3), ...existingPosts].slice(0, MAX_STORED_COMMUNITY_POSTS);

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
 * Generates rich, varied Season-End (league finish & UCL final) media articles and
 * realistic fan community threads covering title/treble/underdog/heartbreak outcomes,
 * Ballon d'Or & individual awards, awakenings, signing verdicts, veteran farewells,
 * relegation buyout spoilers, and next-season Dynasty expectations.
 */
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
        `🏆 [역사 창조] ${userClubName}, 전설의 트레블 완성! ${formatManagerTitle(managerName)} 유럽을 정복하다`,
        `👑 [유럽 최정상] ${leagueKoreanName}·${cupName}·UCL 싹쓸이! ${userClubName} 불멸의 트레블`,
      ],
      `${genKey}-trb`,
    );
    endItems.push({
      id: `${genKey}-lead-treble`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 시즌 결산 특집`,
      priority: 100,
      headline,
      body: `${josa(userClubName, '이/가')} ${leagueKoreanName}(${leaguePoints}점)·${cupName}·UEFA 챔피언스리그 빅이어를 한 시즌에 모두 들어 올렸습니다. ${formatManagerTitle(managerName)}의 전술적 완성도와 선수단의 집중력이 유럽 축구사에 길이 남을 대기록을 써 내려갔습니다.`,
      spoilerTag: `시즌 ${seasonNumber} 트레블 달성`,
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: 'TREBLE',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        playerOvr: topUserPlayer?.p.ovr ?? 90,
        badgeText: '🏆 HISTORIC TREBLE',
        isWin: true,
      },
      comments: mkComments(`${genKey}-trb-c`, [
        { text: `와 이걸 진짜 트레블로 끝내네 ㄷㄷ ${formatManagerTitle(managerName)} 종신 계약서 당장 가져와라` },
        { text: `동상 세울 자리부터 알아봐라 ㅋㅋ 구단 역사상 최고 시즌 확정` },
        { text: `다음 시즌 방어전까지 성공하면 진짜 전설의 왕조 각이다`, isReply: true },
        { text: `우승 상금 두둑하긴 한데 오프시즌 재계약 러시 버틸 수 있으려나 ㄷㄷ` },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-treble`,
      round: roundNum,
      competition: comp,
      boardTag: '개념글',
      title: `실시간 ${userClubName} 트레블 달성 ㅋㅋㅋㅋㅋ 이거 실화냐??`,
      author: pickDistinctHandles(`${genKey}-pt`, 1)[0],
      body: `리그 ${leaguePoints}점 우승에 ${cupName} 먹고 빅이어까지 들어올리는 걸 내 눈으로 보네. 시즌 초반엔 삐끗할 줄 알았는데 ${managerName} 전술 미쳤다 진심. 다들 역사적인 밤 축하하자!!`,
      views: 14200 + (stableHash(`${genKey}-v1`) % 6000),
      upvotes: 890 + (stableHash(`${genKey}-u1`) % 450),
      downvotes: 14,
      comments: mkComments(`${genKey}-pt-c`, [
        { text: `타팀 팬인데 이건 인정 안 할 수가 없다... 그냥 압도적이었음` },
        { text: `${topUserPlayer?.p.name ?? '주장'} 오늘 폼 보고 눈물 났다 진짜` },
        { text: `이제 여름 오프시즌에 재계약 전쟁 버티고 2연패 가면 레전드`, isReply: true },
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
        ? `🏆 [더블 위업] ${userClubName}, 유럽 챔피언스리그 빅이어까지 품에 안았다!`
        : `⭐ [유럽의 왕] ${userClubName}, 극적인 토너먼트 제패로 빅이어 번쩍!`,
      body: `${josa(formatManagerTitle(managerName), '이/가')} 이끈 ${josa(userClubName, '이/가')} 36팀 대장정 끝에 챔피언스리그 우승 트로피를 거머쥐었습니다. 큰 무대에서 빛난 집중력과 교체 카드가 결정적인 차이를 만들었습니다.`,
      spoilerTag: isDouble ? '시즌 더블 · 유럽 정상' : 'UEFA 챔피언스리그 우승',
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: 'UCL CHAMP',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: '⭐ UCL CHAMPIONS',
        isWin: true,
      },
      comments: mkComments(`${genKey}-ucl-c`, [
        { text: `빅이어 든 순간 소리 질렀다 ㅋㅋㅋㅋ 역시 큰 경기는 ${userClubName}이지` },
        { text: `리그에서 조금 흔들려도 챔스 먹으면 모든 게 용서된다 ㄹㅇ` },
        { text: `유럽 정상 상금으로 여름 이적시장 제대로 불태우자`, isReply: true },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-ucl`,
      round: roundNum,
      competition: 'ucl',
      boardTag: '속보',
      title: `챔스 우승했다!! ${userClubName} 빅이어 들어올리는 장면 미쳤네 ㄷㄷ`,
      author: pickDistinctHandles(`${genKey}-pu`, 1)[0],
      body: `토너먼트 내내 심장 쫄깃했는데 끝내 유럽 최정상에 섰다. ${formatManagerTitle(managerName)} 큰 경기 전술 진짜 수준이 다르네.`,
      views: 11200 + (stableHash(`${genKey}-v2`) % 4500),
      upvotes: 710 + (stableHash(`${genKey}-u2`) % 310),
      downvotes: 19,
      comments: mkComments(`${genKey}-pu-c`, [
        { text: `유럽 챔피언이 우리 팀이라니 아직도 안 믿긴다 ㅋㅋㅋ` },
        { text: `이제 발롱도르 후보도 우리 팀에서 나오는 거 아니냐?`, isReply: true },
      ]),
    });
  } else if (finalLeagueRank === 1) {
    const titleTone = isUnbeaten
      ? `🔥 [무패 우승 신화] ${userClubName}, 1패도 허용하지 않은 완벽한 ${leagueKoreanName} 제패!`
      : isNarrowTitle
        ? `⚡ [막판 대역전 드라마] 승점 ${runnerUpGap}점 차 혈투 끝 ${userClubName}, ${leagueKoreanName} 왕좌 등극!`
        : isUnderdogMiracle
          ? `✨ [기적의 동화] 평균 OVR ${teamAvgOvr.toFixed(1)}의 반란! ${userClubName}, ${leagueKoreanName} 우승!`
          : `🏆 [챔피언 확정] ${userClubName}, 승점 ${leaguePoints}점으로 ${leagueKoreanName} 정상 등극!`;
    endItems.push({
      id: `${genKey}-lead-league`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 리그 최종 결산`,
      priority: 98,
      headline: titleTone,
      body: `${formatManagerTitle(managerName)}의 ${josa(userClubName, '이/가')} ${leagueKoreanName} 1위(승점 ${leaguePoints}점)로 시즌을 마감했습니다.${cupWon ? ` 자국 컵(${cupName})까지 거머쥐며 국내 더블을 완성했습니다.` : ''}${uclRunnerUp ? ' 다만 UCL 결승에서의 석패는 다음 시즌 설욕 과제로 남았습니다.' : ''}`,
      spoilerTag: isUnbeaten ? '역사적 무패 우승' : isDouble ? '국내 더블 달성' : `${leagueKoreanName} 챔피언`,
      visualMeta: {
        kind: 'title_parade',
        leftLabel: userClubName,
        rightLabel: '#1 CHAMP',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: isUnbeaten ? 'INVINCIBLES · 무패 우승' : 'LEAGUE CHAMPIONS · 리그 우승',
        isWin: true,
      },
      comments: mkComments(`${genKey}-lg-c`, [
        {
          text: isUnbeaten
            ? `무패 우승을 진짜 해버리네 ㅋㅋㅋ 황금 트로피 제작 들어가라`
            : isNarrowTitle
              ? `최종전까지 피 말리더니 끝내 뒤집었네 ㅋㅋ 심장 떨어질 뻔`
              : `시즌 내내 제일 꾸준한 팀이 우승했다. ${managerName} 전술 완승!`,
        },
        {
          text: uclRunnerUp
            ? `챔스 결승만 잡았으면 완벽했는데 아쉽다 ㅠㅠ 다음 시즌 빅이어 가자`
            : `우승 세리머니 보니까 감동이 밀려온다 진짜`,
          isReply: true,
        },
        {
          text: `트로피 보관함에 황금 컵 올라가는 거 보니까 뿌듯하네 ㅋㅋ`,
        },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-league`,
      round: roundNum,
      competition: comp,
      boardTag: '개념글',
      title: isUnderdogMiracle
        ? `평균 OVR ${teamAvgOvr.toFixed(1)} 스쿼드로 리그 우승한 ${managerName} 실화냐?`
        : `${userClubName} ${leagueKoreanName} 우승 결산! 올 시즌 최고의 순간은?`,
      author: pickDistinctHandles(`${genKey}-pl`, 1)[0],
      body: isUnbeaten
        ? `단 한 번도 안 지고 시즌 끝낸 건 진짜 전설이다. 시너지랑 로테이션 관리 교과서 그 자체.`
        : `승점 ${leaguePoints}점으로 깔끔하게 우승컵 들었다! 이제 ${stage === 'league_end' ? '챔피언스리그' : '다음 시즌 왕조 방어전'} 준비 가보자!`,
      views: 8400 + (stableHash(`${genKey}-v3`) % 3800),
      upvotes: 520 + (stableHash(`${genKey}-u3`) % 280),
      downvotes: 16,
      comments: mkComments(`${genKey}-pl-c`, [
        { text: `초반 드래프트 때 의심했던 사람들 다 무릎 꿇어라 ㅋㅋㅋ` },
        { text: `다음 시즌엔 상대팀들도 분석하고 나올 텐데 전술 변주 잘 준비해야 할 듯`, isReply: true },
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
        ? `💔 [결승의 눈물] ${userClubName}, 빅이어 문턱에서 석패… 그러나 빛난 투혼`
        : `🥈 [한 끗 차 준우승] ${userClubName}, 승점 ${leaguePoints}점 2위 마감 — "다음 시즌 반드시 되찾는다"`,
      body: `${josa(userClubName, '이/가')} 마지막까지 우승 경쟁을 펼쳤으나 정상 문턱에서 아쉽게 고배를 마셨습니다. 현지 매체는 "뼈대는 완성됐다. 여름 이적시장 한두 곳만 보강하면 다음 시즌 가장 유력한 우승 후보"라고 평가했습니다.`,
      spoilerTag: cupWon ? `${cupName} 우승 위안` : '아쉬운 준우승 · 반격 예고',
      visualMeta: {
        kind: 'crisis_press',
        leftLabel: userClubName,
        rightLabel: 'RUNNER-UP',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: 'SO CLOSE · NEXT SEASON',
        isLoss: true,
      },
      comments: mkComments(`${genKey}-ru-c`, [
        { text: `아 진짜 한 끗 차이였는데 너무 아쉽다... 선수들 고생 많았다 ㅠㅠ` },
        { text: `그래도 준우승이면 챔스 티켓 확보했고 상금도 두둑함. 여름에 딱 에이스 하나만 데려오자` },
        { text: `보스만 FA랑 강등팀 바이아웃만 잘 노려도 바로 우승 스쿼드 완성됨`, isReply: true },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-runnerup`,
      round: roundNum,
      competition: comp,
      boardTag: '경기후기',
      title: `준우승 진짜 아쉽다... 그래도 올 시즌 ${userClubName} 박수받을 만함`,
      author: pickDistinctHandles(`${genKey}-pru`, 1)[0],
      body: `마지막에 살짝 미끄러진 게 뼈아프지만 승점 ${leaguePoints}점이면 잘 싸웠다. 이 멤버 그대로 유스랑 여름 보강 얹으면 다음 시즌엔 무조건 우승각.`,
      views: 6100 + (stableHash(`${genKey}-v4`) % 2400),
      upvotes: 310 + (stableHash(`${genKey}-u4`) % 160),
      downvotes: 22,
      comments: mkComments(`${genKey}-pru-c`, [
        { text: `ㄹㅇ 준우승 경험이 약 된다. 다음 시즌 칼 갈고 나오겠네` },
        { text: `오프시즌에 노장 정리하고 젊은 피 수혈하면 바로 1위 찍음`, isReply: true },
      ]),
    });
  } else {
    const headline = isRelegationSurvival
      ? `😮‍💨 [극적 잔류] ${userClubName}, 피 말리는 강등권 혈투 끝 ${finalLeagueRank}위 생존!`
      : isUnderdogMiracle
        ? `🌟 [언더독 돌풍] ${userClubName}, 기대를 뛰어넘은 ${leagueKoreanName} ${finalLeagueRank}위 마감!`
        : cupWon
          ? `🏆 [컵대회 반전] 리그 ${finalLeagueRank}위 아쉬움 털어낸 ${userClubName}, ${cupName} 트로피로 유종의 미!`
          : `📝 [시즌 결산] ${userClubName}, ${leagueKoreanName} ${finalLeagueRank}위(${leaguePoints}점) 마감 — "대대적 반격 예고"`;
    endItems.push({
      id: `${genKey}-lead-other`,
      round: roundNum,
      competition: comp,
      category: 'media',
      sourceLabel: `${outlet} · 시즌 총평`,
      priority: 94,
      headline,
      body: `${josa(userClubName, '이/가')} 승점 ${leaguePoints}점, 리그 ${finalLeagueRank}위로 시즌을 마무리했습니다.${cupWon ? ` 비록 리그 순위는 아쉬웠으나 ${cupName} 우승으로 팬들에게 귀중한 트로피를 선물했습니다.` : ' 현지 언론은 여름 이적시장 리빌딩과 전술 재정비가 다음 시즌 도약의 열쇠라고 짚었습니다.'}`,
      spoilerTag: cupWon ? `${cupName} 우승` : `리그 ${finalLeagueRank}위 결산`,
      visualMeta: {
        kind: cupWon ? 'title_parade' : isUnderdogMiracle ? 'tactical_bigmatch' : 'crisis_press',
        leftLabel: userClubName,
        rightLabel: `#${finalLeagueRank}`,
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: cupWon ? 'CUP CHAMPIONS' : 'SEASON REVIEW',
      },
      comments: mkComments(`${genKey}-oth-c`, [
        {
          text: isRelegationSurvival
            ? `진짜 강등되는 줄 알고 심장 멎을 뻔;; 살아남았으니 여름에 싹 갈아엎자`
            : cupWon
              ? `컵 우승 트로피 하나 건졌으면 실패한 시즌은 절대 아니다!`
              : `아쉬운 시즌이지만 약점이 명확히 보였으니 다음 시즌 반등 기대함`,
        },
        { text: `그래도 ${formatManagerTitle(managerName)}한테 1시즌 더 맡겨보고 리빌딩 지켜봐야지`, isReply: true },
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-other`,
      round: roundNum,
      competition: comp,
      boardTag: '갈드컵',
      title: `${userClubName} 올 시즌 ${finalLeagueRank}위 마감… 솔직한 팬 총평 간다`,
      author: pickDistinctHandles(`${genKey}-po`, 1)[0],
      body: `승점 ${leaguePoints}점이면 솔직히 팬들 눈높이엔 살짝 아쉬운 게 맞음. 근데 스쿼드 세대교체랑 여름 이적시장 보강만 제대로 들어가면 다음 시즌 확 달라질 거라 본다.`,
      views: 5300 + (stableHash(`${genKey}-v5`) % 2200),
      upvotes: 245 + (stableHash(`${genKey}-u5`) % 140),
      downvotes: 38,
      comments: mkComments(`${genKey}-po-c`, [
        { text: `인정할 건 인정하자. 중원이랑 수비 밸런스부터 손봐야 함` },
        { text: `유망주들 훈련장 빡세게 돌려서 다음 시즌 대반전 가자`, isReply: true },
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
      sourceLabel: `France Football · 발롱도르 특보`,
      priority: 97,
      headline: `✨ [발롱도르 수상] ${ballonDorWinner.playerName}, 세계 최고의 별이 되다!`,
      body: `${userClubName}의 ${ballonDorWinner.playerName}(${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움 · 평점 ${ballonDorWinner.avgRating.toFixed(2)})${josaOf(ballonDorWinner.playerName, '이/가')} 전 세계 축구 기자단 투표 끝에 황금 공 발롱도르를 수상했습니다.${worldBestXiUserCount >= 3 ? ` 월드베스트 XI에도 ${userClubName} 선수가 ${worldBestXiUserCount}명이나 이름을 올렸습니다.` : ''}`,
      spoilerTag: `발롱도르 수상 · 월드베스트 ${worldBestXiUserCount}명`,
      visualMeta: {
        kind: 'awards_gala',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: ballonDorWinner.playerName,
        playerSeed: `bd-${ballonDorWinner.playerName}`,
        badgeText: "✨ BALLON D'OR",
      },
      comments: mkComments(`${genKey}-bd-c`, [
        { text: `우리 팀에서 발롱도르 위너가 나오다니 ㄷㄷ 진짜 레전드 그 자체` },
        { text: `평점 ${ballonDorWinner.avgRating.toFixed(2)}에 ${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움이면 이견 0% 만장일치지` },
        { text: `근데 발롱도르 탔으니 오프시즌 재계약 때 연봉 요구 빡셀 듯 ㄷㄷ`, isReply: true },
      ]),
    });
  } else if (leagueMvp?.isUser || topScorer?.isUser || topAssister?.isUser || bestDefender?.isUser) {
    const awardLines: string[] = [];
    if (leagueMvp?.isUser) awardLines.push(`리그 MVP ${leagueMvp.playerName}(평점 ${leagueMvp.avgRating.toFixed(2)})`);
    if (topScorer?.isUser) awardLines.push(`${topScorer.shared ? '공동 ' : ''}득점왕 ${topScorer.playerName}(${topScorer.goals}골)`);
    if (topAssister?.isUser) awardLines.push(`${topAssister.shared ? '공동 ' : ''}도움왕 ${topAssister.playerName}(${topAssister.assists}도움)`);
    if (bestDefender?.isUser) awardLines.push(`최우수 수비수 ${bestDefender.playerName}(${bestDefender.cleanSheets}CS)`);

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
      headline: `🏅 [개인상 석권] ${starName} 앞세운 ${userClubName}, ${leagueKoreanName} 어워즈 휩쓸다`,
      body: `${leagueKoreanName} 시즌 공식 시상식에서 ${awardLines.join(', ')} 등 ${userClubName} 소속 선수들이 개인 트로피를 대거 수상하며 최고의 시즌을 빛냈습니다.`,
      spoilerTag: `개인상 ${awardLines.length}관왕 · 보관함 진열`,
      visualMeta: {
        kind: 'awards_gala',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: starName,
        playerSeed: `aw-${starName}`,
        badgeText: '🏅 LEAGUE AWARDS',
      },
      comments: mkComments(`${genKey}-aw-c`, [
        { text: `${awardLines[0]} 진짜 미친 폼이었다 ㄷㄷ 트로피 보관함 꽉 차겠네` },
        { text: `개인상 휩쓰는 거 보니까 팀 전술이 선수들 장점을 200% 뽑아낸 듯`, isReply: true },
      ]),
    });
  }

  // ── 2.5) RELEGATION / STRUGGLING CLUB BUYOUT SPOILER FOR UPCOMING SUMMER WINDOW ──
  if (relegationBuyoutSpoiler && seasonNumber < 3) {
    const sp = relegationBuyoutSpoiler;
    endItems.push({
      id: `${genKey}-buyout-spoiler`,
      round: roundNum,
      competition: 'offseason',
      category: 'transfer_spoiler',
      sourceLabel: `이적시장 속보 · 바이아웃 스포일러`,
      priority: 93,
      headline: `🔥 [여름 바이아웃 예고] 추락한 ${sp.clubName} 에이스 ${sp.playerName}, 바이아웃 €${sp.buyoutFeeM}M 발동 예정!`,
      body: `하위권으로 추락한 ${sp.clubName}의 핵심 자원 ${sp.playerName}(OVR ${sp.playerOvr})에게 걸려 있던 강등·부진 방출 조항(€${sp.buyoutFeeM}M)이 이번 여름 프리시즌 시장에서 풀릴 전망입니다. 원소속 구단 동의 없이 영입 가능하지만 유럽 빅클럽들의 하이재킹 쟁탈전이 치열할 것으로 보입니다.`,
      spoilerTag: `여름 바이아웃 €${sp.buyoutFeeM}M · 이적 불가 해제`,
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
        statChip: `바이아웃 €${sp.buyoutFeeM}M`,
        badgeText: `🔥 BUYOUT CLAUSE €${sp.buyoutFeeM}M`,
      },
      comments: mkComments(`${genKey}-buy-c`, [
        { text: `와 ${sp.playerName}(OVR ${sp.playerOvr})${josaOf(sp.playerName, '이/가')} €${sp.buyoutFeeM}M 바이아웃이라고?? 여름 열리자마자 바로 질러야지!!` },
        { text: `강등권 팀 에이스라 NFS도 풀린다던데 이거 못 먹으면 배 아플 듯` },
        { text: `근데 꿀매물이라 빅클럽들 하이재킹 확률 빡셀 거임. 재계약비 아껴서 실탄 챙겨둬라`, isReply: true },
        { text: `보스만 FA 대어랑 같이 노리면 이번 여름 역대급 꿀시장 각이네 ㅋㅋ` },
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
          mom: topUserPlayer?.p.name ?? sp.playerName,
          momRating: '8.0',
          formation: '4-3-3',
          tacticName: '균형',
          player: sp.playerName,
          playerOvr: sp.playerOvr,
          playerAge: 25,
          playerRating: '7.50',
          goals: 10,
          assists: 5,
          cleanSheets: 5,
          otherClub: sp.clubName,
          otherRank: 18,
          otherPlayer: sp.playerName,
          otherGoals: 10,
          ovrBefore: sp.playerOvr,
          ovrGain: 0,
          remAdapt: 0,
          nextWinRound: 1,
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
      title: `올 시즌 최고의 수확: ${hero.name} 포텐 각성 (${awk.originalOvr}→${afterOvr}, +${awk.ovrGain}) 결산`,
      author: pickDistinctHandles(`${genKey}-pawk`, 1)[0],
      body: `시즌 초엔 그냥 평범한 자원이었는데 ${josa(formatManagerTitle(managerName), '이/가')} 훈련장 돌리고 시너지 맞춰주더니 단숨에 OVR ${afterOvr} 월드클래스로 진화함 ㅋㅋㅋ 직접 키운 선수라 오프시즌 재계약 충성도 -30% 할인까지 받는다니 효자 그 자체.`,
      views: 7400 + (stableHash(`${genKey}-va`) % 2800),
      upvotes: 480 + (stableHash(`${genKey}-ua`) % 210),
      downvotes: 9,
      comments: mkComments(`${genKey}-pawk-c`, [
        { text: `진짜 이 맛에 육성하는 거지 ㅋㅋㅋ 몸값 몇 배 뛴 거냐` },
        { text: `다음 시즌에도 훈련장 2슬롯 꽉 채워서 제2의 ${hero.name} 키워보자`, isReply: true },
      ]),
    });
  } else if (recentUserTrades.length > 0) {
    const latestTrade = recentUserTrades[recentUserTrades.length - 1];
    const inSt = combinedStats[latestTrade.inPlayer.id];
    const isHit = inSt && inSt.appearances >= 5 && (inSt.avgRating >= 7.1 || inSt.goals + inSt.assists >= 6);
    endPosts.push({
      id: `${genKey}-post-transfer-verdict`,
      round: roundNum,
      competition: comp,
      boardTag: isHit ? '개념글' : '갈드컵',
      title: isHit
        ? `[영입 결산] ${latestTrade.inPlayer.name} 데려온 거 올 시즌 신의 한 수 인정?`
        : `[영입 결산] 솔직히 ${latestTrade.inPlayer.name} 영입은 좀 아쉬웠지 않냐?`,
      author: pickDistinctHandles(`${genKey}-ptv`, 1)[0],
      body: isHit
        ? `시즌 중 합류했는데 적응기 지나자마자 평점 ${inSt?.avgRating.toFixed(2)} 찍으면서 팀 분위기 확 바꿈. ${latestTrade.outPlayer.name} 보낼 때 반신반의했는데 결과로 증명했다.`
        : `기대치에 비해 ${inSt ? `${inSt.appearances}경기 ${inSt.goals}골 ${inSt.assists}도움(평점 ${inSt.avgRating.toFixed(2)})` : '출전과 활약'}은 살짝 밋밋했음. 다음 시즌 프리시즌부터 호흡 맞추면 살아날까?`,
      views: 5800 + (stableHash(`${genKey}-vt`) % 2100),
      upvotes: isHit ? 390 : 210,
      downvotes: isHit ? 14 : 52,
      comments: mkComments(`${genKey}-ptv-c`, [
        { text: isHit ? `ㄹㅇ 돈값 200% 해준 혜자 영입` : `적응기 때문에 초반에 꼬였을 뿐 다음 시즌엔 반등한다에 한 표` },
        { text: `역시 이적시장은 시즌 끝나고 평가해야 정확함 ㅋㅋ`, isReply: true },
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
      sourceLabel: `${outlet} · 헌정 칼럼`,
      priority: 89,
      headline: `👏 [굿바이 레전드] ${retiringVet.name}(${getPlayerAge(retiringVet)}세), 팬들의 기립박수 속 마지막 시즌 마무리`,
      body: `${userClubName}의 라커룸을 지탱한 베테랑 ${josa(retiringVet.name, '이/가')} 관중들의 뜨거운 환호 속에 시즌을 마쳤습니다. 오프시즌 은퇴 여부에 모든 시선이 쏠리고 있습니다.`,
      spoilerTag: '베테랑 라스트 댄스',
      visualMeta: {
        kind: 'veteran_farewell',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: retiringVet.name,
        playerSeed: retiringVet.id,
        playerAge: getPlayerAge(retiringVet),
        badgeText: '👏 LAST DANCE',
      },
      comments: mkComments(`${genKey}-vet-c`, [
        { text: `나이 먹고도 끝까지 뛰어준 ${retiringVet.name} 진짜 존경한다 ㅠㅠ` },
        { text: `은퇴하더라도 우리 팀 역사에 영원히 남을 레전드`, isReply: true },
      ]),
    });
  } else if (stage === 'season_final' && seasonNumber < 3) {
    const totalL = priorLeagueTitles + (finalLeagueRank === 1 ? 1 : 0);
    const totalU = priorUclTitles + (uclWon ? 1 : 0);
    const nextNum = seasonNumber + 1;
    const hypeTitle =
      seasonNumber === 2 && (totalL === 2 || totalU === 2)
        ? `🔥 [쓰리핏 카운트다운] 2연패 ${userClubName}, 시즌 3 전설의 3연패 '라스트 댄스' 예고!`
        : totalL >= 1 || totalU >= 1
          ? `👑 [왕조 방어전 개막 임박] 시즌 ${nextNum} 앞둔 ${userClubName}, 유럽 강호들의 집중 견제 속 연패 도전`
          : `🔄 [시즌 ${nextNum} 반격 선언] ${formatManagerTitle(managerName)}, 오프시즌 유스·이적 리빌딩으로 정상 탈환 정조준`;
    endItems.push({
      id: `${genKey}-dynasty-preview`,
      round: roundNum,
      competition: 'offseason',
      category: 'media',
      sourceLabel: `${outlet2} · 오프시즌 프리뷰`,
      priority: 88,
      headline: hypeTitle,
      body: `시즌 ${seasonNumber}의 여운이 채 가시기도 전에, 축구계는 벌써 ${userClubName}의 시즌 ${nextNum} 구상에 주목하고 있습니다. 핵심 선수 재계약 협상, 유스 아카데미 콜업, 보스만 FA 및 바이아웃 사냥이 왕조의 향방을 가를 전망입니다.`,
      spoilerTag: `시즌 ${nextNum}/3 왕조 예고`,
      visualMeta: {
        kind: 'wonderkid_rising',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: `${genKey}-dyn`,
        badgeText: `SEASON ${nextNum} DYNASTY`,
      },
      comments: mkComments(`${genKey}-dyn-c`, [
        {
          text:
            seasonNumber === 2 && (totalL === 2 || totalU === 2)
              ? `2연패 찍었으니 시즌 3 쓰리핏만 하면 진짜 역대 최강 왕조 등극이다 ㄷㄷ`
              : `오프시즌에 재계약비 계산 잘해서 보스만 FA 대어 하나만 낚아도 다음 시즌 씹어먹는다`,
        },
        { text: `유스 아카데미에서 80대 성골 초신성 하나만 튀어나와라 제발 🙏`, isReply: true },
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
