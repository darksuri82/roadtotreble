import {
  ADAPTING_FLOP_TEMPLATES,
  BIG_WIN_TEMPLATES,
  COMMUNITY_HANDLES,
  GOLDEN_RACE_TEMPLATES,
  LOSS_TEMPLATES,
  NORMAL_MATCH_TEMPLATES,
  RIVAL_SLUMP_TEMPLATES,
  TACTICS_ALERT_TEMPLATES,
  TITLE_RACE_TEMPLATES,
  TRAINING_AND_VET_TEMPLATES,
  TRANSFER_DEAL_TEMPLATES,
  UNSUNG_HERO_TEMPLATES,
  type CommunityPostTemplate,
  type CommunityTemplateContext,
} from '../data/newsTemplates';
import type {
  AiOffseasonTransferLog,
  CommunityBoardPost,
  SeasonNewsFeedState,
  SeasonNewsItem,
} from '../types/dynasty';
import type {
  AwakeningPremonitionRecord,
  FormationId,
  TacticalAdaptationState,
  TransferHistoryEntry,
} from '../types/game';
import type {
  Club,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
  TacticId,
} from '../types/league';
import type { Player } from '../types/player';
import { getPlayerAge, isPlayerRetiringLocked } from './dynastyAgingEngine';
import { USER_CLUB_ID } from './matchEngine';
import { TACTICS } from './tacticEngine';
import { evaluateTacticalExposure } from './tacticalAdaptationEngine';
import { getClubCoreAceIds, getNextTransferWindowRound } from './transferEngine';

const NEWS_ENGINE_SCHEMA_VERSION = 'v2';
const MAX_STORED_NEWS_ITEMS = 14;
const MAX_STORED_COMMUNITY_POSTS = 15;

const MEDIA_OUTLETS: Record<LeagueId, readonly string[]> = {
  epl: ['BBC Sport', 'Sky Sports', 'The Athletic UK'],
  laliga: ['MARCA', 'AS', 'Relevo'],
  seriea: ['La Gazzetta', 'Sky Sport Italia', 'Corriere dello Sport'],
  bundesliga: ['Kicker', 'Sky Sport DE', 'BILD Sport'],
  ligue1: ["L'Équipe", 'RMC Sport', 'Foot Mercato'],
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
): CommunityPostTemplate {
  const fresh = pool.filter((t) => !usedIds.has(t.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  return pick(candidates, seed);
}

function instantiateCommunityPost(params: {
  template: CommunityPostTemplate;
  ctx: CommunityTemplateContext;
  id: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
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
  transferWindows: [number, number, number];
  completedWindows: number[];
  lastUserMatch: MatchResult | null;
  allPlayerStats: Record<string, PlayerSeasonStats>;
  tacticalAdaptation?: TacticalAdaptationState;
  focusedDevelopmentPlayerIds?: string[];
  awakeningProgressByPlayerId?: Record<string, number>;
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  playerAdaptationMatches?: Record<string, number>;
  recentUserTrades?: TransferHistoryEntry[];
  recentAiTransfers?: AiOffseasonTransferLog[];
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
    focusedDevelopmentPlayerIds = [],
    awakeningProgressByPlayerId = {},
    awakeningPremonitions = {},
    playerAdaptationMatches = {},
    recentUserTrades = [],
    recentAiTransfers = [],
  } = params;

  const genKey = `${NEWS_ENGINE_SCHEMA_VERSION}-s${seasonNumber}-${competition}-r${round}`;
  if (prevFeed && prevFeed.lastGeneratedKey === genKey) {
    return prevFeed;
  }

  // If upgrading from legacy v1 feed (missing v2 prefix), discard stale repetitive entries cleanly
  const isLegacyFeed = Boolean(
    prevFeed && prevFeed.lastGeneratedKey && !prevFeed.lastGeneratedKey.startsWith(`${NEWS_ENGINE_SCHEMA_VERSION}-`),
  );
  const existingItems = isLegacyFeed ? [] : (prevFeed?.items ?? []);
  const existingPosts = isLegacyFeed ? [] : (prevFeed?.communityPosts ?? []);

  // Collect recently used topicKeys and templateIds (last 4 rounds) to guarantee zero repetition!
  const recentPostTopicKeys = new Set<string>(
    existingPosts
      .filter((p) => Math.abs(round - p.round) <= 4 && p.topicKey)
      .map((p) => p.topicKey!),
  );
  const recentPostTemplateIds = new Set<string>(
    existingPosts
      .filter((p) => Math.abs(round - p.round) <= 5 && p.templateId)
      .map((p) => p.templateId!),
  );
  const recentNewsTopicKeys = new Set<string>(
    existingItems
      .filter((it) => Math.abs(round - it.round) <= 3 && it.topicKey)
      .map((it) => it.topicKey!),
  );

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

  const slumpThreshold = Math.max(10, Math.ceil(standings.length * 0.55));
  const slumpingAceClubs = standings
    .map((row, idx) => ({ row, rank: idx + 1 }))
    .filter(({ row, rank }) => !row.isUser && rank >= slumpThreshold)
    .map(({ row, rank }) => {
      const roster = aiRosters[row.teamId] ?? [];
      const coreIds = getClubCoreAceIds(roster);
      const ace = roster.find((p) => coreIds.has(p.id));
      return ace ? { clubName: row.teamName, rank, ace } : null;
    })
    .filter((x): x is { clubName: string; rank: number; ace: Player } => Boolean(x));

  const exposure = evaluateTacticalExposure({
    history: tacticalAdaptation?.history ?? [],
    formation,
    tactic: activeTactic,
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
  };

  // ── A) REAL COMPLETED BIG TRANSFER (User recent trade OR Offseason AI Big Deal) ──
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
      const [h1, h2, h3] = pickDistinctHandles(`${genKey}-utrade`, 3);
      newItems.push({
        id: `${genKey}-big-user-transfer`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: `${outlet} · 오피셜 분석`,
        priority: starIn.ovr >= 85 ? 100 : 90,
        topicKey,
        headline: `[오피셜 여파] ${fromClub} ➔ ${userClubName} · ${starIn.name}(OVR ${starIn.ovr}) 합류에 리그 판도 들썩`,
        body: `${userClubName}이 ${fromClub}에서 ${starIn.name}을 전격 영입하며 스쿼드 체급을 끌어올렸습니다. 현지 전문가들은 "적응기만 무사히 넘기면 우승 레이스의 결정적 게임체인저"라고 평가했습니다.`,
        spoilerTag: `${fromClub} ➔ ${userClubName} · OVR ${starIn.ovr} 빅딜`,
        visualMeta: {
          kind: 'transfer_deal',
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
            text: `아니 ${starIn.name}을 진짜 데려오네 ㅋㅋ 프런트 일 미쳤다 ㄹㅇ`,
            likes: 284 + (stableHash(`${genKey}-utl1`) % 190),
          },
          {
            author: h2,
            text: `${fromClub} 팬들 지금 뒷목 잡고 쓰러졌을 듯 ㅋㅋㅋㅋㅋ`,
            likes: 162 + (stableHash(`${genKey}-utl2`) % 130),
          },
          {
            author: h3,
            text: `적응기만 무사히 넘기면 리그 씹어먹는다. 우승컵 닦아놔라`,
            likes: 98 + (stableHash(`${genKey}-utl3`) % 90),
            isReply: true,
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
  } else if (recentAiTransfers.length > 0 && (round <= 3 || round % 6 === 0)) {
    const bigAiMove = pick(recentAiTransfers.slice(0, 8), `${genKey}-aimove`);
    const topicKey = `ai-trade-${bigAiMove.playerId}`;
    if (!recentNewsTopicKeys.has(topicKey)) {
      const [h1, h2, h3] = pickDistinctHandles(`${genKey}-aimove`, 3);
      newItems.push({
        id: `${genKey}-ai-bigdeal`,
        round,
        competition,
        category: 'transfer_spoiler',
        sourceLabel: `${outlet} · 빅딜 브리핑`,
        priority: 87,
        topicKey,
        headline: `[라이벌 빅딜] ${bigAiMove.fromClubName} ➔ ${bigAiMove.toClubName}, ${bigAiMove.playerName}(OVR ${bigAiMove.ovr}) 전격 합류`,
        body: `${bigAiMove.toClubName}이 ${bigAiMove.fromClubName}의 핵심 자원 ${bigAiMove.playerName}(${bigAiMove.age}세 · OVR ${bigAiMove.ovr})을 품으며 전력을 대폭 보강했습니다.`,
        spoilerTag: `${bigAiMove.fromClubName} ➔ ${bigAiMove.toClubName} · AI 빅딜`,
        visualMeta: {
          kind: 'transfer_deal',
          leftLabel: bigAiMove.fromClubName,
          rightLabel: bigAiMove.toClubName,
          leftColor: '#f43f5e',
          rightColor: '#38bdf8',
          playerName: bigAiMove.playerName,
          playerSeed: bigAiMove.playerId,
          playerOvr: bigAiMove.ovr,
          playerPosition: bigAiMove.position,
          badgeText: 'RIVAL BLOCKBUSTER',
        },
        comments: [
          {
            author: h1,
            text: `${bigAiMove.toClubName} 미쳤네 ㅋㅋㅋ ${bigAiMove.playerName}까지 줏어가냐`,
            likes: 196 + (stableHash(`${genKey}-ail1`) % 140),
          },
          {
            author: h2,
            text: `${bigAiMove.fromClubName} 팬들 오열 중 ㅋㅋㅋ 대체 누구로 메우려고 팔았냐`,
            likes: 132 + (stableHash(`${genKey}-ail2`) % 95),
          },
          {
            author: h3,
            text: `우리 팀이랑 맞대결할 때 저 선수 전담 마크 걸어야겠네 ㄷㄷ`,
            likes: 88 + (stableHash(`${genKey}-ail3`) % 70),
            isReply: true,
          },
        ],
      });
    }

    const postTopic = `post-aitrade-${bigAiMove.playerId}`;
    if (!recentPostTopicKeys.has(postTopic)) {
      const tpl = TRANSFER_DEAL_TEMPLATES[2];
      newPosts.push(
        instantiateCommunityPost({
          template: tpl,
          ctx: {
            ...baseCtx,
            otherClub: bigAiMove.toClubName,
            otherPlayer: bigAiMove.playerName,
            playerOvr: bigAiMove.ovr,
          },
          id: `${genKey}-post-aimove`,
          round,
          competition,
          topicKey: postTopic,
          seed: `${genKey}-post-aimove`,
        }),
      );
    }
  }

  // ── B) TRANSFER WINDOW NFS SPOILER OR GOLDEN RACE / WONDERKID / LAST DANCE ──
  if (nearTransferWindow && slumpingAceClubs.length > 0) {
    const target = pick(slumpingAceClubs, `${genKey}-nfs`);
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-nfs`, 3);
    newItems.push({
      id: `${genKey}-transfer-nfs`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '이적시장 단독 속보',
      priority: 93,
      topicKey: `nfs-${target.ace.id}`,
      headline: `[단독] ${target.clubName}(${target.rank}위) 추락… 핵심 에이스 ${target.ace.name}(OVR ${target.ace.ovr}) NFS 흔들린다`,
      body: `${nextWinRound}R 이적시장 개장을 앞두고 성적 부진에 빠진 ${target.clubName}의 에이스 ${target.ace.name}에 대한 협상 문이 열릴 조짐입니다. 구단 내부에서도 급매·대형 딜 검토설이 흘러나옵니다.`,
      spoilerTag: `${nextWinRound}R 이적창 · ${target.clubName} NFS 해제 유력`,
      visualMeta: {
        kind: 'transfer_deal',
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

    if (ourTopScorer && ourTopScorer.st!.goals >= 6 && round % 3 === 0 && !recentNewsTopicKeys.has(`gold-${ourTopScorer.p.id}`)) {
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
        body: `매 라운드 날카로운 결정력을 뽐내는 ${ourTopScorer.p.name}(${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움 · 평점 ${ourTopScorer.st!.avgRating.toFixed(2)})이 올 시즌 골든부트와 최우수 선수 유력 후보로 떠올랐습니다.`,
        spoilerTag: `${ourTopScorer.st!.goals}골 ${ourTopScorer.st!.assists}도움 · 평점 ${ourTopScorer.st!.avgRating.toFixed(2)}`,
        visualMeta: {
          kind: 'golden_race',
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
    } else if (retiringStars.length > 0 && round % 4 === 0) {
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
          body: `${vet.player.name}가 현지 인터뷰에서 이번 시즌을 끝으로 축구화를 벗겠다는 뜻을 밝혔습니다. 이에 따라 이적시장 매물에서도 제외됩니다.`,
          spoilerTag: `은퇴 예정 · 이적 불가`,
          visualMeta: {
            kind: 'last_dance',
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
          body: `${star.clubName}의 어린 재능 ${star.player.name}(OVR ${star.player.ovr})이 연일 압도적 경기력을 선보이며 빅클럽 스카우트들의 레이더망을 뜨겁게 달구고 있습니다.`,
          spoilerTag: `차기 시즌 폭풍 성장 후보`,
          visualMeta: {
            kind: 'rising_star',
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
      (p.awakening.awakenedSeasonNumber === undefined
        ? seasonNumber === 1
        : p.awakening.awakenedSeasonNumber === seasonNumber),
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
      body: `OVR ${megaAwakened.awakening!.originalOvr}에서 ${awkAfterOvr}로 폭풍 성장한 ${megaAwakened.name}을 두고 현지 언론은 "${userClubName} 감독의 육성 안목이 이적시장을 뒤흔들었다"고 극찬했습니다.`,
      spoilerTag: `대각성 +${megaAwakened.awakening!.ovrGain} · 오프시즌 유지비 50% 감면`,
      visualMeta: {
        kind: 'training_boom',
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
          text: `아니 OVR ${megaAwakened.awakening!.originalOvr}짜리를 ${awkAfterOvr}로 만들어놓네 ㅋㅋㅋ 감독이 아니라 연금술사냐`,
          likes: 342 + (stableHash(`${genKey}-mgl1`) % 220),
        },
        {
          author: h2,
          text: `우리 팀이었으면 진작 벤치 썩히다 헐값에 팔았을 텐데 개부럽다 진심;;`,
          likes: 204 + (stableHash(`${genKey}-mgl2`) % 140),
        },
        {
          author: h3,
          text: `심지어 각성분 유지비 50% 감면이라며? 진짜 날먹 육성 레전드네 ㅋㅋㅋㅋ`,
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
      body: `코칭스태프에 따르면 잠재력이 꿈틀대고 있는 ${p.name}(OVR ${p.ovr})이 강팀전이나 결정적 무대에서 한 방을 터뜨리면 초대형 도약이 임박한 상태입니다.`,
      spoilerTag: `⚡꿈틀 활성 · 선발 기용 & 시너지 4선+ 유지`,
      visualMeta: {
        kind: 'training_boom',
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
          text: `설령 시즌 안에 안 터져도 오프시즌에 +2~+3 스텝업 보장이라 손해 없음 개꿀`,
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
        kind: 'training_boom',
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
  if (exposure.tier === 'danger' || exposure.tier === 'warning') {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tac`, 3);
    newItems.push({
      id: `${genKey}-tactics-exp`,
      round,
      competition,
      category: 'tactics',
      sourceLabel: '전술 분석칼럼',
      priority: exposure.tier === 'danger' ? 91 : 73,
      topicKey: `tactics-exp-${formation}-${activeTactic}`,
      headline:
        exposure.tier === 'danger'
          ? `⚠️ "패턴이 완전히 읽혔다"… 라이벌 감독들, ${userClubName}의 ${formation}·${tacName} 맞춤 파훼 준비`
          : `🔍 리그 분석관들, ${userClubName}의 반복되는 ${formation} (${tacName}) 전개 집중 해부`,
      body: `최근 ${exposure.consecutiveExactStreak}경기 연속 동일 전술이 이어지면서 강팀 감독들이 하프타임 전부터 맞춤형 카운터 전술을 꺼내 들 가능성이 커졌습니다.`,
      spoilerTag: `전술 노출도 ${Math.round(exposure.exposureScore)} · 포메이션/전술 변주 권장`,
      visualMeta: {
        kind: 'tactics_alert',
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
          text: `ㄴ 전술 딱 1경기만 바꿔도 노출도 확 떨어지던데 감독 고집이 너무 셈 ㄹㅇ`,
          likes: 76 + (stableHash(`${genKey}-tl3`) % 60),
          isReply: true,
        },
      ],
    });
  }

  if (lastUserMatch) {
    const oppClubColor = clubsById.get(oppId)?.primaryColor ?? '#64748b';
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-match`, 3);

    if (uGoals >= oGoals + 3 || (uGoals > oGoals && oppRank <= 6)) {
      const winHeadlines = [
        `"완벽한 화력쇼" ${userClubName}, ${oppName} ${scoreText} 대파… ${lastUserMatch.momPlayerName} 원맨쇼`,
        `"명장의 수싸움" ${userClubName}, ${oppName}(${oppRank}위) 상대로 ${scoreText} 완승`,
        `"유럽 최강 폼" ${lastUserMatch.momPlayerName} 맹활약 앞세운 ${userClubName}, ${oppName} ${scoreText} 격파`,
      ];
      newItems.push({
        id: `${genKey}-our-bigwin`,
        round,
        competition,
        category: 'tactics',
        sourceLabel: `${outlet} · 매치 리포트`,
        priority: uGoals >= oGoals + 3 ? 94 : 85,
        topicKey: `bigwin-r${round}`,
        headline: pick(winHeadlines, `${genKey}-wh`),
        body: `치밀한 경기 운영과 압도적 공격 전개로 ${oppName}을 무력화했습니다. MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})의 활약으로 리그 ${userRank}위를 질주 중입니다.`,
        spoilerTag: `리그 ${userRank}위 · MOM ${lastUserMatch.momPlayerName} (${lastUserMatch.momRating.toFixed(1)})`,
        visualMeta: {
          kind: 'big_win',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: lastUserMatch.momPlayerName,
          playerSeed: momPlayerObj?.id ?? lastUserMatch.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: uGoals >= oGoals + 3 ? 'DOMINANT WIN · 대승' : 'BIG MATCH VICTORY',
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
            text: `이 폼이면 트레블에 3시즌 왕조까지 그냥 각 잡히는데? ㄷㄷ`,
            likes: 112 + (stableHash(`${genKey}-wl3`) % 95),
            isReply: true,
          },
        ],
      });
    } else if (uGoals < oGoals) {
      const lossHeadlines = [
        `"충격의 ${oppName}전 ${scoreText} 패배"… ${userClubName}, 우승 레이스 비상등 켜졌나`,
        `"무너진 수비 라인" ${userClubName}, ${oppName} 원정/홈에서 뼈아픈 ${scoreText} 패배`,
        `${oppName}의 맞춤 카운터에 당했다… ${userClubName}, ${scoreText} 패배로 분위기 반전 시급`,
      ];
      newItems.push({
        id: `${genKey}-our-loss`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 긴급 진단`,
        priority: oGoals - uGoals >= 2 ? 92 : 83,
        topicKey: `loss-r${round}`,
        headline: pick(lossHeadlines, `${genKey}-lh`),
        body: `${oppName}에게 뼈아픈 패배를 당하며 분위기가 가라앉았습니다. 현지 언론은 "전술 변화와 로테이션으로 빠르게 반등하지 못하면 순위표 경쟁에서 밀릴 수 있다"고 지적했습니다.`,
        spoilerTag: `리그 ${userRank}위 · 전술/라인업 재정비 필요`,
        visualMeta: {
          kind: 'shock_defeat',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: momPlayerObj?.name ?? userClubName,
          playerSeed: momPlayerObj?.id ?? 'loss-player',
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: 'SHOCK DEFEAT · 반등 시급',
          isLoss: true,
        },
        comments: [
          {
            author: h1,
            text: `아니 ${oppName}한테 ${scoreText} 쳐발리는 게 말이 되냐?? 눈 썩는 줄 알았네 진짜`,
            likes: 224 + (stableHash(`${genKey}-ll1`) % 180),
          },
          {
            author: h2,
            text: `감독 전술 다 읽혀서 털리는데 왜 하프타임에 라인업을 안 흔듬? 명장 호소인 검거 완료`,
            likes: 158 + (stableHash(`${genKey}-ll2`) % 130),
          },
          {
            author: h3,
            text: `ㄴ 야 아직 ${userRank}위고 시즌 한참 남았음 ㅋㅋ 한 경기 졌다고 벌써 경질 타령이냐`,
            likes: 94 + (stableHash(`${genKey}-ll3`) % 75),
            isReply: true,
          },
        ],
      });
    } else {
      newItems.push({
        id: `${genKey}-our-match`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        priority: 77,
        topicKey: `match-r${round}`,
        headline:
          uGoals > oGoals
            ? `${userClubName}, ${oppName} ${scoreText} 꺾고 승점 3점 수확… 리그 ${userRank}위 순항`
            : `${userClubName}, ${oppName}과 치열한 접전 끝 ${scoreText} 무승부`,
        body: `MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})을 앞세운 ${userClubName}이 ${round}라운드를 마무리했습니다.`,
        spoilerTag: `리그 ${userRank}위 · ${scoreText}`,
        visualMeta: {
          kind: 'big_win',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: oppClubColor,
          scoreText,
          playerName: lastUserMatch.momPlayerName,
          playerSeed: momPlayerObj?.id ?? lastUserMatch.momPlayerName,
          playerOvr: momPlayerObj?.ovr,
          playerPosition: momPlayerObj?.position,
          badgeText: uGoals > oGoals ? `ROUND ${round} · VICTORY` : `ROUND ${round} · DRAW`,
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
            text: `현재 ${userRank}위면 페이스 괜찮음. 훈련장 원석들도 슬슬 출전 시간 챙겨주자`,
            likes: 74 + (stableHash(`${genKey}-nl2`) % 65),
          },
        ],
      });
    }
  }

  // ── E) DIVERSE NON-REPETITIVE COMMUNITY BOARD POSTS (2~3 Fresh Angles Every Round!) ──
  // Slot 1: Match reaction post (Big win / Shock loss / Normal match) — guaranteed unique template
  if (lastUserMatch) {
    const matchPool =
      uGoals >= oGoals + 3 || (uGoals > oGoals && oppRank <= 6)
        ? BIG_WIN_TEMPLATES
        : uGoals < oGoals
          ? LOSS_TEMPLATES
          : NORMAL_MATCH_TEMPLATES;
    const tpl = pickUnusedTemplate(matchPool, recentPostTemplateIds, `${genKey}-cmatch`);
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
      },
      weight: 84,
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

  // 7) Title / Top 4 Standings Race Drama
  secondaryCandidates.push({
    topicKey: `title-race-r${Math.floor(round / 3)}`,
    pool: TITLE_RACE_TEMPLATES,
    ctx: baseCtx,
    weight: 72,
  });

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
    unreadCount: Math.min(9, (isLegacyFeed ? 0 : prevFeed?.unreadCount ?? 0) + sortedNewItems.length),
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
  topScorer?: { playerName: string; isUser: boolean; goals: number } | null;
  topAssister?: { playerName: string; isUser: boolean; assists: number } | null;
  bestDefender?: { playerName: string; isUser: boolean; cleanSheets: number; avgRating: number } | null;
  worldBestXiUserCount?: number;
}

/**
 * Generates rich, varied Season-End (league finish & UCL final) media articles and
 * realistic fan community threads covering title/treble/underdog/heartbreak outcomes,
 * Ballon d'Or & individual awards, awakenings, signing verdicts, veteran farewells,
 * and next-season Dynasty expectations.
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
        `🏆 [역사 창조] ${userClubName}, 전설의 트레블 완성! ${managerName} 감독 유럽을 정복하다`,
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
      body: `${userClubName}이 ${leagueKoreanName}(${leaguePoints}점)·${cupName}·UEFA 챔피언스리그 빅이어를 한 시즌에 모두 들어 올렸습니다. ${managerName} 감독의 전술적 완성도와 선수단의 집중력이 유럽 축구사에 길이 남을 대기록을 써 내려갔습니다.`,
      spoilerTag: `시즌 ${seasonNumber} 트레블 달성`,
      visualMeta: {
        kind: 'big_win',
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
        { text: `와 이걸 진짜 트레블로 끝내네 ㄷㄷ ${managerName} 감독 종신 계약서 당장 가져와라` },
        { text: `동상 세울 자리부터 알아봐라 ㅋㅋ 구단 역사상 최고 시즌 확정` },
        { text: `다음 시즌 방어전까지 성공하면 진짜 전설의 왕조 각이다`, isReply: true },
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
        { text: `이제 여름 오프시즌에 노화랑 유지비 버티고 2연패 가면 레전드`, isReply: true },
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
      body: `${managerName} 감독이 이끈 ${userClubName}이 36팀 대장정 끝에 챔피언스리그 우승 트로피를 거머쥐었습니다. 큰 무대에서 빛난 집중력과 교체 카드가 결정적인 차이를 만들었습니다.`,
      spoilerTag: isDouble ? '시즌 더블 · 유럽 정상' : 'UEFA 챔피언스리그 우승',
      visualMeta: {
        kind: 'big_win',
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
      ]),
    });

    endPosts.push({
      id: `${genKey}-post-ucl`,
      round: roundNum,
      competition: 'ucl',
      boardTag: '속보',
      title: `챔스 우승했다!! ${userClubName} 빅이어 들어올리는 장면 미쳤네 ㄷㄷ`,
      author: pickDistinctHandles(`${genKey}-pu`, 1)[0],
      body: `토너먼트 내내 심장 쫄깃했는데 끝내 유럽 최정상에 섰다. ${managerName} 감독 큰 경기 전술 진짜 수준이 다르네.`,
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
      body: `${managerName} 감독의 ${userClubName}이 ${leagueKoreanName} 1위(승점 ${leaguePoints}점)로 시즌을 마감했습니다.${cupWon ? ` 자국 컵(${cupName})까지 거머쥐며 국내 더블을 완성했습니다.` : ''}${uclRunnerUp ? ' 다만 UCL 결승에서의 석패는 다음 시즌 설욕 과제로 남았습니다.' : ''}`,
      spoilerTag: isUnbeaten ? '역사적 무패 우승' : isDouble ? '국내 더블 달성' : `${leagueKoreanName} 챔피언`,
      visualMeta: {
        kind: 'big_win',
        leftLabel: userClubName,
        rightLabel: '#1 CHAMP',
        leftColor: userClubPrimaryColor,
        playerName: topUserPlayer?.p.name ?? managerName,
        playerSeed: topUserPlayer?.p.id ?? genKey,
        badgeText: isUnbeaten ? 'INVINCIBLES' : 'LEAGUE CHAMPIONS',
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
      body: `${userClubName}이 마지막까지 우승 경쟁을 펼쳤으나 정상 문턱에서 아쉽게 고배를 마셨습니다. 현지 매체는 "뼈대는 완성됐다. 여름 이적시장 한두 곳만 보강하면 다음 시즌 가장 유력한 우승 후보"라고 평가했습니다.`,
      spoilerTag: cupWon ? `${cupName} 우승 위안` : '아쉬운 준우승 · 반격 예고',
      visualMeta: {
        kind: 'shock_defeat',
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
      body: `${userClubName}이 승점 ${leaguePoints}점, 리그 ${finalLeagueRank}위로 시즌을 마무리했습니다.${cupWon ? ` 비록 리그 순위는 아쉬웠으나 ${cupName} 우승으로 팬들에게 귀중한 트로피를 선물했습니다.` : ' 현지 언론은 여름 이적시장 리빌딩과 전술 재정비가 다음 시즌 도약의 열쇠라고 짚었습니다.'}`,
      spoilerTag: cupWon ? `${cupName} 우승` : `리그 ${finalLeagueRank}위 결산`,
      visualMeta: {
        kind: cupWon || isUnderdogMiracle ? 'big_win' : 'tactics_alert',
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
        { text: `그래도 ${managerName} 감독한테 1시즌 더 맡겨보고 리빌딩 지켜봐야지`, isReply: true },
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
      body: `${userClubName}의 ${ballonDorWinner.playerName}(${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움 · 평점 ${ballonDorWinner.avgRating.toFixed(2)})이 전 세계 축구 기자단 투표 끝에 황금 공 발롱도르를 수상했습니다.${worldBestXiUserCount >= 3 ? ` 월드베스트 XI에도 ${userClubName} 선수가 ${worldBestXiUserCount}명이나 이름을 올렸습니다.` : ''}`,
      spoilerTag: `발롱도르 수상 · 월드베스트 ${worldBestXiUserCount}명`,
      visualMeta: {
        kind: 'golden_race',
        leftLabel: userClubName,
        leftColor: userClubPrimaryColor,
        playerName: ballonDorWinner.playerName,
        playerSeed: `bd-${ballonDorWinner.playerName}`,
        badgeText: "✨ BALLON D'OR",
      },
      comments: mkComments(`${genKey}-bd-c`, [
        { text: `우리 팀에서 발롱도르 위너가 나오다니 ㄷㄷ 진짜 레전드 그 자체` },
        { text: `평점 ${ballonDorWinner.avgRating.toFixed(2)}에 ${ballonDorWinner.goals}골 ${ballonDorWinner.assists}도움이면 이견 0% 만장일치지` },
      ]),
    });
  } else if (leagueMvp?.isUser || topScorer?.isUser || topAssister?.isUser || bestDefender?.isUser) {
    const awardLines: string[] = [];
    if (leagueMvp?.isUser) awardLines.push(`리그 MVP ${leagueMvp.playerName}(평점 ${leagueMvp.avgRating.toFixed(2)})`);
    if (topScorer?.isUser) awardLines.push(`득점왕 ${topScorer.playerName}(${topScorer.goals}골)`);
    if (topAssister?.isUser) awardLines.push(`도움왕 ${topAssister.playerName}(${topAssister.assists}도움)`);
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
        kind: 'golden_race',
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
      body: `시즌 초엔 그냥 평범한 자원이었는데 ${managerName} 감독이 훈련장 돌리고 시너지 맞춰주더니 단숨에 OVR ${afterOvr} 월드클래스로 진화함 ㅋㅋㅋ 오프시즌 유지비도 50% 감면이라니 효자 그 자체.`,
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
      body: `${userClubName}의 라커룸을 지탱한 베테랑 ${retiringVet.name}이 관중들의 뜨거운 환호 속에 시즌을 마쳤습니다. 오프시즌 은퇴 여부에 모든 시선이 쏠리고 있습니다.`,
      spoilerTag: '베테랑 라스트 댄스',
      visualMeta: {
        kind: 'last_dance',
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
          : `🔄 [시즌 ${nextNum} 반격 선언] ${managerName} 감독, 오프시즌 유스·이적 리빌딩으로 정상 탈환 정조준`;
    endItems.push({
      id: `${genKey}-dynasty-preview`,
      round: roundNum,
      competition: 'offseason',
      category: 'media',
      sourceLabel: `${outlet2} · 오프시즌 프리뷰`,
      priority: 88,
      headline: hypeTitle,
      body: `시즌 ${seasonNumber}의 여운이 채 가시기도 전에, 축구계는 벌써 ${userClubName}의 시즌 ${nextNum} 구상에 주목하고 있습니다. 베테랑 에이징, 유스 아카데미 콜업, 그리고 여름 프리시즌 이적시장이 왕조의 향방을 가를 전망입니다.`,
      spoilerTag: `시즌 ${nextNum}/3 왕조 예고`,
      visualMeta: {
        kind: 'rising_star',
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
              : `오프시즌에 유지비 계산 잘해서 알짜 영입 하나만 터뜨리면 다음 시즌도 씹어먹는다`,
        },
        { text: `유스 아카데미에서 80대 초신성 하나만 튀어나와라 제발 🙏`, isReply: true },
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
  };
}
