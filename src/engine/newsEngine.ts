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

const MAX_STORED_NEWS_ITEMS = 14;
const MAX_STORED_COMMUNITY_POSTS = 14;

const MEDIA_OUTLETS: Record<LeagueId, readonly string[]> = {
  epl: ['BBC Sport', 'Sky Sports', 'The Athletic UK'],
  laliga: ['MARCA', 'AS', 'Relevo'],
  seriea: ['La Gazzetta', 'Sky Sport Italia', 'Corriere dello Sport'],
  bundesliga: ['Kicker', 'Sky Sport DE', 'BILD Sport'],
  ligue1: ["L'Équipe", 'RMC Sport', 'Foot Mercato'],
};

const DC_FM_HANDLES = [
  'ㅇㅇ(223.38)',
  'ㅇㅇ(118.235)',
  'ㅇㅇ(59.14)',
  '에펨코_해축러',
  '새벽3시직관',
  '축알못감별사',
  '전술판찢었다',
  '명장호소인감시단',
  '유망주코인풀매수',
  '트레블못하면삭발',
  '국밥전술단',
  '해축갤고인물',
  '빅클럽스카우터',
  '억까방지위원회',
  '칼치오광인',
  '라리가수비수',
] as const;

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
  while (out.length < count && step < 40) {
    const h = pick(DC_FM_HANDLES, `${seed}-h-${step}`);
    if (!out.includes(h)) out.push(h);
    step += 1;
  }
  return out;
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
  /** Recent completed user transfer deals (for transfer arrow headline & community reaction) */
  recentUserTrades?: TransferHistoryEntry[];
  /** Recent offseason AI-to-AI big deals (for rival transfer news & community reaction) */
  recentAiTransfers?: AiOffseasonTransferLog[];
}

/**
 * Generates rich illustrated news articles (sorted by headline priority so the biggest
 * story always leads with a pixel-art banner + article comments) AND a separate
 * FMKorea / DC Football Gallery style community board feed.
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

  const genKey = `s${seasonNumber}-${competition}-r${round}`;
  if (prevFeed && prevFeed.lastGeneratedKey === genKey) {
    return prevFeed;
  }

  const outlet = pick(MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl, `${genKey}-outlet`);
  const validSquad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const newItems: SeasonNewsItem[] = [];
  const newPosts: CommunityBoardPost[] = [];
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const userRank = Math.max(
    1,
    standings.findIndex((r) => r.teamId === USER_CLUB_ID) + 1,
  );

  // ── 0) REAL COMPLETED BIG TRANSFER (User recent trade OR Offseason AI Big Deal) ──
  const latestUserTrade = recentUserTrades[recentUserTrades.length - 1];
  const isFreshUserTrade =
    Boolean(latestUserTrade) &&
    competition === 'league' &&
    Math.abs(round - latestUserTrade.round) <= 2 &&
    Boolean(latestUserTrade.inPlayer);

  if (isFreshUserTrade && latestUserTrade) {
    const starIn = latestUserTrade.inPlayer;
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-utrade`, 3);
    const fromClub = starIn.club || 'FA';
    const isBigStar = starIn.ovr >= 85;
    newItems.push({
      id: `${genKey}-big-user-transfer`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: `${outlet} · 오피셜 분석`,
      priority: isBigStar ? 100 : 88,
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
        playerOvr: starIn.ovr,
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
          text: `적응기 3경기만 버티면 리그 씹어먹는다. 우승컵 닦아놔라`,
          likes: 98 + (stableHash(`${genKey}-utl3`) % 90),
          isReply: true,
        },
      ],
    });

    newPosts.push({
      id: `${genKey}-post-utrade`,
      round,
      competition,
      boardTag: '갈드컵',
      title: `[오피셜 반응] ${userClubName}, ${fromClub}에서 ${starIn.name}(${starIn.ovr}) 빼온 거 밸붕 아니냐??`,
      author: h1,
      body: `아니 이적시장 열리자마자 ${starIn.name}을 털어가네 ㅋㅋㅋ ${fromClub} 보드진 대체 뭐함? 이 정도면 리그 우승 경쟁 끝난 거 아니냐고 ㄹㅇ`,
      views: 4210 + (stableHash(`${genKey}-utv`) % 3800),
      upvotes: 245 + (stableHash(`${genKey}-utu`) % 190),
      downvotes: 18 + (stableHash(`${genKey}-utd`) % 35),
      comments: [
        {
          author: h2,
          text: `돈으로 다 찍어누르네 ㅋㅋ FFP 조사 들어가야 되는 거 아님?`,
          likes: 114 + (stableHash(`${genKey}-utc1`) % 80),
        },
        {
          author: h3,
          text: `ㄴ 배아프면 너네도 데려오든가 ㅋㅋ 어림도 없지`,
          likes: 178 + (stableHash(`${genKey}-utc2`) % 95),
          isReply: true,
        },
        {
          author: pick(DC_FM_HANDLES, `${genKey}-utc3h`),
          text: `근데 적응기 동안 폼 안 올라오면 바로 먹튀각 잡힘 두고 보자 ㅋ`,
          likes: 64 + (stableHash(`${genKey}-utc3`) % 50),
        },
      ],
    });
  } else if (recentAiTransfers.length > 0 && (round <= 3 || round % 7 === 0)) {
    const bigAiMove = pick(recentAiTransfers.slice(0, 6), `${genKey}-aimove`);
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-aimove`, 3);
    newItems.push({
      id: `${genKey}-ai-bigdeal`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: `${outlet} · 빅딜 브리핑`,
      priority: 86,
      headline: `[라이벌 빅딜] ${bigAiMove.fromClubName} ➔ ${bigAiMove.toClubName}, ${bigAiMove.playerName}(OVR ${bigAiMove.ovr}) 전격 합류`,
      body: `${bigAiMove.toClubName}이 ${bigAiMove.fromClubName}의 핵심 자원 ${bigAiMove.playerName}(${bigAiMove.age}세 · OVR ${bigAiMove.ovr})을 품으며 전력을 대폭 보강했습니다. 올 시즌 라이벌 구도 재편의 핵심 변수로 꼽힙니다.`,
      spoilerTag: `${bigAiMove.fromClubName} ➔ ${bigAiMove.toClubName} · AI 빅딜`,
      visualMeta: {
        kind: 'transfer_deal',
        leftLabel: bigAiMove.fromClubName,
        rightLabel: bigAiMove.toClubName,
        leftColor: '#f43f5e',
        rightColor: '#38bdf8',
        playerName: bigAiMove.playerName,
        playerOvr: bigAiMove.ovr,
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

    newPosts.push({
      id: `${genKey}-post-aimove`,
      round,
      competition,
      boardTag: '이적루머',
      title: `[충격] ${bigAiMove.fromClubName}에서 ${bigAiMove.toClubName}로 ${bigAiMove.playerName}(${bigAiMove.ovr}) 이적 실화냐 ㅋㅋ`,
      author: h1,
      body: `아니 같은 유럽 무대에서 ${bigAiMove.playerName}을 라이벌한테 넘겨주네 ㅋㅋㅋ ${bigAiMove.fromClubName} 프런트 첩자 아니냐 진심`,
      views: 3680 + (stableHash(`${genKey}-aiv`) % 2900),
      upvotes: 188 + (stableHash(`${genKey}-aiu`) % 150),
      downvotes: 11 + (stableHash(`${genKey}-aid`) % 25),
      comments: [
        {
          author: h2,
          text: `저 팀 이제 만날 때마다 존나 까다로워지겠네;;`,
          likes: 95 + (stableHash(`${genKey}-aic1`) % 70),
        },
        {
          author: h3,
          text: `ㄴ 쫄? 우리 팀 전술로 그냥 뚫어버리면 됨 ㅋㅋ`,
          likes: 121 + (stableHash(`${genKey}-aic2`) % 80),
          isReply: true,
        },
      ],
    });
  }

  // ── 1) Transfer Window NFS / Shock Bargain Spoiler OR AI Youngster / Retiring Vet ──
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

  if (nearTransferWindow && slumpingAceClubs.length > 0) {
    const target = pick(slumpingAceClubs, `${genKey}-nfs`);
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-nfs`, 3);
    newItems.push({
      id: `${genKey}-transfer-nfs`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '이적시장 단독 속보',
      priority: 92,
      headline: `[단독] ${target.clubName}(${target.rank}위) 추락… 핵심 에이스 ${target.ace.name}(OVR ${target.ace.ovr}) NFS 흔들린다`,
      body: `${nextWinRound}R 이적시장 개장을 앞두고 성적 부진에 빠진 ${target.clubName}의 에이스 ${target.ace.name}에 대한 협상 문이 열릴 조짐입니다. 구단 보드진 내부에서도 급매·대형 딜 검토설이 흘러나오고 있습니다.`,
      spoilerTag: `${nextWinRound}R 이적창 · ${target.clubName} NFS 해제 유력`,
      visualMeta: {
        kind: 'transfer_deal',
        leftLabel: target.clubName,
        rightLabel: `${userClubName}?`,
        leftColor: '#ef4444',
        rightColor: userClubPrimaryColor,
        playerName: target.ace.name,
        playerOvr: target.ace.ovr,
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

    newPosts.push({
      id: `${genKey}-post-slump-rival`,
      round,
      competition,
      boardTag: '속보',
      title: `${target.clubName} 현재 리그 ${target.rank}위 근황 ㅋㅋㅋㅋ ${target.ace.name} 불쌍해서 눈물난다`,
      author: h1,
      body: `아니 ${target.clubName} 팀 꼬라지가 왜 저럼?? ${target.ace.name}(OVR ${target.ace.ovr}) 혼자 통나무 들다가 허리 부러지겠네 ㅋㅋㅋ ${nextWinRound}R 이적시장 열리면 바로 탈출 선언할 각임`,
      views: 5120 + (stableHash(`${genKey}-nfsv`) % 3400),
      upvotes: 312 + (stableHash(`${genKey}-nfsu`) % 220),
      downvotes: 14 + (stableHash(`${genKey}-nfsd`) % 30),
      comments: [
        {
          author: h2,
          text: `명문 호소인 구단 컷 ㅋㅋㅋㅋ 강등권 체험학습 중이냐`,
          likes: 189 + (stableHash(`${genKey}-nfsc1`) % 120),
        },
        {
          author: h3,
          text: `${userClubName} 프런트야 뭐하냐 당장 현금 싸들고 가서 ${target.ace.name} 모셔와라!!`,
          likes: 142 + (stableHash(`${genKey}-nfsc2`) % 95),
        },
      ],
    });
  } else {
    const aiYoungStars = Object.entries(aiRosters)
      .flatMap(([cid, roster]) => {
        const club = clubsById.get(cid);
        if (!club || club.isUser) return [];
        return roster
          .filter((p) => !p.isLegend && getPlayerAge(p) <= 21 && p.ovr >= 80)
          .map((p) => ({ clubName: club.name, player: p, st: allPlayerStats[p.id] }));
      })
      .sort((a, b) => (b.st?.avgRating ?? 0) - (a.st?.avgRating ?? 0) || b.player.ovr - a.player.ovr);

    const retiringStars = Object.entries(aiRosters)
      .flatMap(([cid, roster]) => {
        const club = clubsById.get(cid);
        if (!club || club.isUser) return [];
        return roster
          .filter((p) => isPlayerRetiringLocked(p) && p.ovr >= 78)
          .map((p) => ({ clubName: club.name, player: p }));
      });

    if (retiringStars.length > 0 && round % 4 === 0) {
      const vet = pick(retiringStars, `${genKey}-ret`);
      const [h1, h2] = pickDistinctHandles(`${genKey}-ret`, 2);
      newItems.push({
        id: `${genKey}-retire`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        priority: 62,
        headline: `"라스트 댄스" ${vet.clubName} 베테랑 ${vet.player.name}(${getPlayerAge(vet.player)}세), 올 시즌 끝으로 은퇴 시사`,
        body: `${vet.player.name}가 현지 인터뷰에서 이번 시즌을 끝으로 축구화를 벗겠다는 뜻을 밝혔습니다. 이에 따라 이적시장 매물에서도 제외됩니다.`,
        spoilerTag: `은퇴 예정 · 이적 불가`,
        visualMeta: {
          kind: 'rising_star',
          leftLabel: vet.clubName,
          playerName: vet.player.name,
          playerOvr: vet.player.ovr,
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
    } else if (aiYoungStars.length > 0) {
      const star = pick(aiYoungStars.slice(0, 6), `${genKey}-aiyouth`);
      const [h1, h2] = pickDistinctHandles(`${genKey}-aiyouth`, 2);
      newItems.push({
        id: `${genKey}-aiyouth`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        priority: 58,
        headline: `유럽이 주목하는 ${getPlayerAge(star.player)}세 초신성 ${star.player.name}(${star.clubName}), 차세대 발롱도르 예약`,
        body: `${star.clubName}의 어린 재능 ${star.player.name}(OVR ${star.player.ovr})이 연일 압도적 경기력을 선보이며 빅클럽 스카우트들의 레이더망을 뜨겁게 달구고 있습니다.`,
        spoilerTag: `차기 시즌 폭풍 성장 후보`,
        visualMeta: {
          kind: 'rising_star',
          leftLabel: star.clubName,
          playerName: star.player.name,
          playerOvr: star.player.ovr,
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
            text: `다음 시즌 오프시즌 지나면 OVR 훅 오를 듯. 몸값 더 오르기 전에 노려봐라`,
            likes: 94 + (stableHash(`${genKey}-yl2`) % 75),
          },
        ],
      });
    }
  }

  // ── 2) Training Ground / Awakening Boom ──
  const premonitionPlayers = validSquad.filter((p) => Boolean(awakeningPremonitions[p.id]) && !p.awakening);
  const nearPremonitionPlayers = validSquad.filter(
    (p) =>
      focusedDevelopmentPlayerIds.includes(p.id) &&
      !p.awakening &&
      !awakeningPremonitions[p.id] &&
      (awakeningProgressByPlayerId[p.id] ?? 0) >= 68,
  );
  const megaAwakened = validSquad.find((p) => p.awakening && p.awakening.ovrGain >= 7);

  if (megaAwakened && round % 3 === 1) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-mega`, 3);
    newItems.push({
      id: `${genKey}-train-mega`,
      round,
      competition,
      category: 'training',
      sourceLabel: `${outlet} · 특집`,
      priority: 95,
      headline: `🔥 "+${megaAwakened.awakening!.ovrGain} 초대박 대각성" ${megaAwakened.name}, 유럽 최고의 육성 신화`,
      body: `OVR ${megaAwakened.awakening!.originalOvr}에서 ${megaAwakened.ovr}로 폭풍 성장한 ${megaAwakened.name}을 두고 현지 언론은 "${userClubName} 감독의 육성 안목이 이적시장을 뒤흔들었다"고 극찬했습니다.`,
      spoilerTag: `대각성 +${megaAwakened.awakening!.ovrGain} · 오프시즌 유지비 50% 감면`,
      visualMeta: {
        kind: 'training_boom',
        playerName: megaAwakened.name,
        ovrBefore: megaAwakened.awakening!.originalOvr,
        playerOvr: megaAwakened.ovr,
        badgeText: `🔥 MEGA AWAKENING +${megaAwakened.awakening!.ovrGain}`,
      },
      comments: [
        {
          author: h1,
          text: `아니 OVR ${megaAwakened.awakening!.originalOvr}짜리를 ${megaAwakened.ovr}로 만들어놓네 ㅋㅋㅋ 감독이 아니라 연금술사냐`,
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

    newPosts.push({
      id: `${genKey}-post-mega`,
      round,
      competition,
      boardTag: '개념글',
      title: `[충격] ${megaAwakened.name} OVR ${megaAwakened.awakening!.originalOvr}→${megaAwakened.ovr} (+${megaAwakened.awakening!.ovrGain}) ㅋㅋㅋㅋ 이게 가능함??`,
      author: h1,
      body: `드래프트 때 싼값에 데려와서 훈련장에 박아두더니 그냥 월드클래스로 개조해버렸네 ㅋㅋㅋ ${userClubName} 스카우트 팀 노벨상 줘라 ㄹㅇ`,
      views: 6820 + (stableHash(`${genKey}-mgv`) % 4500),
      upvotes: 428 + (stableHash(`${genKey}-mgu`) % 280),
      downvotes: 8 + (stableHash(`${genKey}-mgd`) % 18),
      comments: [
        {
          author: h2,
          text: `시너지 4선 딱 맞춰서 키운 거 보소… 게임 제대로 할 줄 아네`,
          likes: 187 + (stableHash(`${genKey}-mgc1`) % 90),
        },
        {
          author: h3,
          text: `ㄴ ㄹㅇ 비싼 클래식 도배하는 것보다 저렇게 원석 터뜨리는 게 진짜 맛도리임`,
          likes: 139 + (stableHash(`${genKey}-mgc2`) % 80),
          isReply: true,
        },
      ],
    });
  } else if (premonitionPlayers.length > 0) {
    const p = premonitionPlayers[0];
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-prem`, 3);
    newItems.push({
      id: `${genKey}-train-prem`,
      round,
      competition,
      category: 'training',
      sourceLabel: '훈련장 긴급 리포트',
      priority: 85,
      headline: `⚡ ${p.name}, 훈련장 완벽 장악… "큰 경기 한 방이면 각성 대폭발 직전"`,
      body: `코칭스태프에 따르면 잠재력이 꿈틀대고 있는 ${p.name}(OVR ${p.ovr})이 강팀전이나 결정적 무대에서 한 방을 터뜨리면 초대형 도약이 임박한 상태입니다.`,
      spoilerTag: `⚡꿈틀 활성 · 선발 기용 & 시너지 4선+ 유지`,
      visualMeta: {
        kind: 'training_boom',
        playerName: p.name,
        playerOvr: p.ovr,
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
      priority: 72,
      headline: `[훈련장 비하인드] ${p.name}, 집중 육성 숙련도 ${pct}% 돌파`,
      body: `${userClubName} 훈련장에서 ${p.name}의 날카로운 움직임이 화제입니다. 주포지션과 시너지 4선 이상을 유지하면 곧 ⚡잠재력 꿈틀 전조가 열릴 전망입니다.`,
      spoilerTag: `육성 ${pct}% · ⚡꿈틀 임박`,
      visualMeta: {
        kind: 'training_boom',
        playerName: p.name,
        playerOvr: p.ovr,
        badgeText: `훈련 숙련도 ${pct}% · ⚡꿈틀 임박`,
      },
    });
  }

  // ── 3) Tactical Exposure & Big-Match Headline (with visual scoreboard!) ──
  const exposure = evaluateTacticalExposure({
    history: tacticalAdaptation?.history ?? [],
    formation,
    tactic: activeTactic,
  });

  if (exposure.tier === 'danger' || exposure.tier === 'warning') {
    const tacName = TACTICS[activeTactic]?.name ?? activeTactic;
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-tac`, 3);
    newItems.push({
      id: `${genKey}-tactics-exp`,
      round,
      competition,
      category: 'tactics',
      sourceLabel: '전술 분석칼럼',
      priority: exposure.tier === 'danger' ? 89 : 74,
      headline:
        exposure.tier === 'danger'
          ? `⚠️ "패턴이 완전히 읽혔다"… 라이벌 감독들, ${userClubName}의 ${formation}·${tacName} 맞춤 파훼 준비`
          : `🔍 리그 분석관들, ${userClubName}의 반복되는 ${formation} (${tacName}) 전개 집중 해부`,
      body: `최근 ${exposure.consecutiveExactStreak}경기 연속 동일 전술이 이어지면서 강팀 감독들이 하프타임 전부터 맞춤형 카운터 전술을 꺼내 들 가능성이 커졌습니다.`,
      spoilerTag: `전술 노출도 ${Math.round(exposure.exposureScore)} · 포메이션/전술 변주 권장`,
      visualMeta: {
        kind: 'tactics_alert',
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

  // Always check our team's latest match for a vivid Hero Match Report & Community Hot Post!
  if (lastUserMatch) {
    const isHome = lastUserMatch.homeTeamId === USER_CLUB_ID;
    const uGoals = isHome ? lastUserMatch.homeGoals : lastUserMatch.awayGoals;
    const oGoals = isHome ? lastUserMatch.awayGoals : lastUserMatch.homeGoals;
    const oppId = isHome ? lastUserMatch.awayTeamId : lastUserMatch.homeTeamId;
    const oppName = clubsById.get(oppId)?.name ?? '상대 팀';
    const oppRank = standings.findIndex((r) => r.teamId === oppId) + 1;
    const scoreText = `${uGoals} - ${oGoals}`;
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-match`, 3);

    if (uGoals >= oGoals + 3 || (uGoals > oGoals && oppRank > 0 && oppRank <= 6)) {
      newItems.push({
        id: `${genKey}-our-bigwin`,
        round,
        competition,
        category: 'tactics',
        sourceLabel: `${outlet} · 매치 리포트`,
        priority: uGoals >= oGoals + 3 ? 91 : 84,
        headline:
          uGoals >= oGoals + 3
            ? `"완벽한 화력쇼" ${userClubName}, ${oppName} ${scoreText} 대파… ${lastUserMatch.momPlayerName} 원맨쇼`
            : `"명장의 수싸움" ${userClubName}, 상위권 ${oppName}(${oppRank}위) ${scoreText} 제압`,
        body: `치밀한 경기 운영과 압도적 공격 전개로 ${oppName}을 무력화했습니다. MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})의 활약으로 현재 리그 ${userRank}위를 질주 중입니다.`,
        spoilerTag: `리그 ${userRank}위 · MOM ${lastUserMatch.momPlayerName} (${lastUserMatch.momRating.toFixed(1)})`,
        visualMeta: {
          kind: 'big_match',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: '#64748b',
          scoreText,
          playerName: lastUserMatch.momPlayerName,
          badgeText: uGoals >= oGoals + 3 ? 'DOMINANT VICTORY · 대승' : 'BIG MATCH WIN · 상위권 제압',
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

      newPosts.push({
        id: `${genKey}-post-win`,
        round,
        competition,
        boardTag: '개념글',
        title: `솔직히 ${oppName} ${scoreText}로 개박살낸 거 실화냐?? ${lastUserMatch.momPlayerName} 그냥 발롱도르 줘라`,
        author: h1,
        body: `새벽에 안 자고 본 보람이 있네 ㄹㅇ. ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)}) 공 잡을 때마다 상대 수비수들 단체로 얼음 됨 ㅋㅋㅋ ${userClubName} 경기력 요즘 유럽 원탑 아니냐 진심`,
        views: 5840 + (stableHash(`${genKey}-wv`) % 4200),
        upvotes: 382 + (stableHash(`${genKey}-wu`) % 260),
        downvotes: 19 + (stableHash(`${genKey}-wd`) % 32),
        comments: [
          {
            author: h2,
            text: `ㅇㅈ ㅋㅋ 저게 축구지 무슨 예술을 하고 자빠졌네`,
            likes: 164 + (stableHash(`${genKey}-wc1`) % 110),
          },
          {
            author: h3,
            text: `근데 솔직히 ${oppName}이 오늘 너무 못해서 거품 조금 낀 거 아님? 다음 빅매치 보고 판단함`,
            likes: 24 + (stableHash(`${genKey}-wc2`) % 28),
          },
          {
            author: pick(DC_FM_HANDLES, `${genKey}-wc3h`),
            text: `ㄴ 억까 어그로 컷 ㅅㄱ ㅋㅋㅋ 팩트는 현재 ${userClubName} ${userRank}위라는 거임`,
            likes: 215 + (stableHash(`${genKey}-wc3`) % 120),
            isReply: true,
          },
        ],
      });
    } else if (uGoals < oGoals) {
      newItems.push({
        id: `${genKey}-our-loss`,
        round,
        competition,
        category: 'media',
        sourceLabel: `${outlet} · 긴급 진단`,
        priority: oGoals - uGoals >= 2 ? 90 : 80,
        headline: `"충격의 ${oppName}전 ${scoreText} 패배"… ${userClubName}, 우승 레이스 비상등 켜졌나`,
        body: `${oppName}에게 뼈아픈 패배를 당하며 분위기가 가라앉았습니다. 현지 언론은 "전술 변화와 로테이션으로 빠르게 반등하지 못하면 순위표 경쟁에서 밀릴 수 있다"고 지적했습니다.`,
        spoilerTag: `리그 ${userRank}위 · 전술/라인업 재정비 필요`,
        visualMeta: {
          kind: 'big_match',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: '#ef4444',
          scoreText,
          playerName: lastUserMatch.momPlayerName,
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

      newPosts.push({
        id: `${genKey}-post-loss`,
        round,
        competition,
        boardTag: '실시간',
        title: `[속보] ${oppName}한테 ${scoreText} 쳐발리고 아직도 ${formation} 고집하는 감독 수준.jpg`,
        author: h1,
        body: `아니 공격 전개는 다 막히고 뒷공간은 고속도로 뚫리는데 왜 전술을 안 바꾸냐고 ㅋㅋㅋ 선수들 체력도 바닥인데 교체 타이밍도 느려 터졌음. 다음 라운드도 이 꼬라지면 진짜 트럭 보낸다`,
        views: 6490 + (stableHash(`${genKey}-lv`) % 4800),
        upvotes: 294 + (stableHash(`${genKey}-lu`) % 240),
        downvotes: 48 + (stableHash(`${genKey}-ld`) % 55),
        comments: [
          {
            author: h2,
            text: `ㄹㅇ 경질각 씨게 잡히네;; 이 스쿼드로 ${oppName}한테 지는 게 레전드다`,
            likes: 148 + (stableHash(`${genKey}-lc1`) % 95),
          },
          {
            author: h3,
            text: `전술 노출도 확인 좀 해라 제발 ㅠㅠ 상대 감독이 대놓고 카운터 들고 나왔잖아`,
            likes: 192 + (stableHash(`${genKey}-lc2`) % 110),
          },
          {
            author: pick(DC_FM_HANDLES, `${genKey}-lc3h`),
            text: `ㄴ 맞는 말이긴 한데 다음 경기 이기면 또 '갓독님 죄송합니다' 이럴 애들 천지임 ㅋㅋ`,
            likes: 176 + (stableHash(`${genKey}-lc3`) % 105),
            isReply: true,
          },
        ],
      });
    } else {
      // Standard victory or draw -> ensure user club still has an engaging hero-capable article
      newItems.push({
        id: `${genKey}-our-match`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        priority: 76,
        headline:
          uGoals > oGoals
            ? `${userClubName}, ${oppName} ${scoreText} 꺾고 승점 3점 수확… 리그 ${userRank}위 순항`
            : `${userClubName}, ${oppName}과 치열한 접전 끝 ${scoreText} 무승부`,
        body: `MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})을 앞세운 ${userClubName}이 ${round}라운드를 마무리했습니다.`,
        spoilerTag: `리그 ${userRank}위 · ${scoreText}`,
        visualMeta: {
          kind: 'big_match',
          leftLabel: userClubName,
          rightLabel: oppName,
          leftColor: userClubPrimaryColor,
          rightColor: '#475569',
          scoreText,
          playerName: lastUserMatch.momPlayerName,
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

      newPosts.push({
        id: `${genKey}-post-match`,
        round,
        competition,
        boardTag: '경기후기',
        title:
          uGoals > oGoals
            ? `${oppName}전 ${scoreText} 꾸역승이냐 실력이냐? 솔직 후기 간다`
            : `${oppName}전 ${scoreText} 무승부… 오늘 경기 보면서 혈압 오른 포인트 정리`,
        author: h1,
        body:
          uGoals > oGoals
            ? `경기 내용 살짝 답답한 구간도 있었는데 결국 ${lastUserMatch.momPlayerName}(${lastUserMatch.momRating.toFixed(1)})가 해결해 주네 ㅋㅋ 우승팀은 원래 못 하는 날도 이기는 법임`
            : `아니 찬스를 몇 개를 날려먹는 거임;; ${oppName} 골키퍼 오늘 야신 강림한 줄 알았다 진심. 다음 라운드엔 공격진 컨디션 좀 보고 뽑자`,
        views: 2890 + (stableHash(`${genKey}-mv`) % 2200),
        upvotes: 132 + (stableHash(`${genKey}-mu`) % 120),
        downvotes: 15 + (stableHash(`${genKey}-md`) % 24),
        comments: [
          {
            author: h2,
            text:
              uGoals > oGoals
                ? `ㅇㅈ 이기면 장땡이지 ㅋㅋ 다음 경기도 연승 가즈아`
                : `ㄹㅇ 후반에 총공세 눌렀는데도 안 들어가서 키보드 부술 뻔 ㅋㅋ`,
            likes: 88 + (stableHash(`${genKey}-mc1`) % 70),
          },
          {
            author: h3,
            text: `근데 2D 중계에서 에이스 마크 걸어두니까 확실히 실점 덜 하더라 꿀팁임`,
            likes: 62 + (stableHash(`${genKey}-mc2`) % 55),
          },
        ],
      });
    }
  }

  // ── 4) Extra Juicy Community Hot Posts (Adapting Signing Flop / Ballon d'Or Carry / Aging Vet) ──
  const adaptingPlayers = validSquad.filter((p) => (playerAdaptationMatches[p.id] ?? 0) > 0);
  const adaptingSlump = adaptingPlayers.find((p) => {
    const r = lastUserMatch?.playerRatings.find((pr) => pr.playerId === p.id);
    return r && r.rating <= 6.7 && r.goals === 0 && r.assists === 0;
  });

  const hotStar = validSquad
    .map((p) => ({ p, st: allPlayerStats[p.id] }))
    .filter((x) => x.st && x.st.appearances >= 5 && x.st.avgRating >= 7.5)
    .sort((a, b) => (b.st?.avgRating ?? 0) - (a.st?.avgRating ?? 0))[0];

  const agingVet = validSquad.find((p) => !p.isLegend && getPlayerAge(p) >= 34 && p.stamina <= 78);

  if (adaptingSlump) {
    const rem = playerAdaptationMatches[adaptingSlump.id] ?? 1;
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-flop`, 3);
    newPosts.push({
      id: `${genKey}-post-flop`,
      round,
      competition,
      boardTag: '갈드컵',
      title: `아니 ${adaptingSlump.name} 저 돈 주고 데려온 거 먹튀 사기 당한 거 아니냐??`,
      author: h1,
      body: `패스는 다 따로 놀고 볼 터치는 튕겨 나가고 ㅋㅋㅋ 적응기 ${rem}경기 남았다고 쉴드 치는 애들 다 나와봐라. 전 소속팀에서 잘하던 애 맞냐고 ㄹㅇ`,
      views: 4920 + (stableHash(`${genKey}-fv`) % 3100),
      upvotes: 248 + (stableHash(`${genKey}-fu`) % 180),
      downvotes: 62 + (stableHash(`${genKey}-fd`) % 65),
      comments: [
        {
          author: h2,
          text: `환불 버튼 어디 있냐 ㅋㅋㅋㅋ 적응기 끝나고도 저러면 역사급 먹튀 등극임`,
          likes: 152 + (stableHash(`${genKey}-fc1`) % 95),
        },
        {
          author: h3,
          text: `ㄴ 야 시스템상 적응기 동안 시너지 반토막+실효 OVR -1이라 원래 그럼 ㅋㅋ 냄비 근성 ㄷㄷ`,
          likes: 198 + (stableHash(`${genKey}-fc2`) % 120),
          isReply: true,
        },
        {
          author: pick(DC_FM_HANDLES, `${genKey}-fc3h`),
          text: `난 ${adaptingSlump.name} 코인 존버한다. ${rem}경기 뒤에 떡상해서 입 다물게 해줄 듯`,
          likes: 84 + (stableHash(`${genKey}-fc3`) % 65),
        },
      ],
    });
  } else if (hotStar) {
    const [h1, h2, h3] = pickDistinctHandles(`${genKey}-hot`, 3);
    newPosts.push({
      id: `${genKey}-post-hotstar`,
      round,
      competition,
      boardTag: '개념글',
      title: `[데이터] ${hotStar.p.name} 평균 평점 ${hotStar.st!.avgRating.toFixed(2)} (${hotStar.st!.goals}골 ${hotStar.st!.assists}도움) ··· 그냥 인간계가 아님 ㄷㄷ`,
      author: h1,
      body: `아니 ${hotStar.p.name} 스탯 좀 봐라 ㅋㅋㅋ 매 경기 혼자서 리그를 부수고 다니네. 올해 발롱도르 다른 선수 주면 그건 진짜 축구계 비리다`,
      views: 5310 + (stableHash(`${genKey}-hv`) % 3600),
      upvotes: 344 + (stableHash(`${genKey}-hu`) % 220),
      downvotes: 12 + (stableHash(`${genKey}-hd`) % 20),
      comments: [
        {
          author: h2,
          text: `${hotStar.p.name} 없으면 ${userClubName} 어쩔 뻔했냐 ㅋㅋ 매 라운드 캐리 머신`,
          likes: 174 + (stableHash(`${genKey}-hc1`) % 110),
        },
        {
          author: h3,
          text: agingVet
            ? `근데 ${agingVet.name}(${getPlayerAge(agingVet)}세)은 후반 가면 체력 훅 빠지더라. 오프시즌에 세대교체 준비해야 될 듯`
            : `부상만 당하지 마라 제발 ㅠㅠ ${hotStar.p.name} 다치면 시즌 끝남`,
          likes: 112 + (stableHash(`${genKey}-hc2`) % 85),
        },
      ],
    });
  }

  // Sort this round's news by priority descending so the biggest story leads at the very top
  const sortedNewItems = [...newItems]
    .sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50))
    .slice(0, 4);

  const existingItems = prevFeed?.items ?? [];
  const mergedItems = [...sortedNewItems, ...existingItems].slice(0, MAX_STORED_NEWS_ITEMS);

  const existingPosts = prevFeed?.communityPosts ?? [];
  const mergedPosts = [...newPosts.slice(0, 3), ...existingPosts].slice(0, MAX_STORED_COMMUNITY_POSTS);

  return {
    items: mergedItems,
    communityPosts: mergedPosts,
    lastGeneratedKey: genKey,
    unreadCount: Math.min(9, (prevFeed?.unreadCount ?? 0) + sortedNewItems.length),
  };
}
