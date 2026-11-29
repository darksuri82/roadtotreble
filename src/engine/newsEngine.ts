import type {
  NewsCommunityComment,
  SeasonNewsFeedState,
  SeasonNewsItem,
} from '../types/dynasty';
import type {
  AwakeningPremonitionRecord,
  FormationId,
  TacticalAdaptationState,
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

const MAX_STORED_NEWS_ITEMS = 12; // Keeps last ~3 rounds compact for localStorage

const MEDIA_OUTLETS: Record<LeagueId, readonly string[]> = {
  epl: ['BBC Sport', 'Sky Sports', 'The Athletic UK'],
  laliga: ['Marca', 'AS', 'Relevo'],
  seriea: ['La Gazzetta', 'Sky Sport Italia', 'Corriere dello Sport'],
  bundesliga: ['Kicker', 'Sky Sport DE', 'BILD Sport'],
  ligue1: ["L'Équipe", 'RMC Sport', 'Foot Mercato'],
};

const COMMUNITY_HANDLES = [
  '축잘알_99',
  '새벽축덕',
  '해축갤러',
  '전술충감독',
  '우리팀우승가자',
  '심야중계러',
  '에펨고인물',
  '축구도사',
  '스카우터김',
  '벤치워머',
  '원정서포터',
  '트레블기원',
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

export function createInitialNewsFeedState(): SeasonNewsFeedState {
  return {
    items: [],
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
}

/**
 * Generates 3~4 concise, gameplay-useful news & community reaction cards for the current round,
 * merging with a rolling 12-item history so localStorage stays lightweight.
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
  } = params;

  const genKey = `s${seasonNumber}-${competition}-r${round}`;
  if (prevFeed && prevFeed.lastGeneratedKey === genKey) {
    return prevFeed;
  }

  const outlet = pick(MEDIA_OUTLETS[leagueId] ?? MEDIA_OUTLETS.epl, `${genKey}-outlet`);
  const validSquad = [...starters, ...bench].filter((p): p is Player => p !== null);
  const newItems: SeasonNewsItem[] = [];
  const clubsById = new Map(clubs.map((c) => [c.id, c]));
  const userRank = Math.max(
    1,
    standings.findIndex((r) => r.teamId === USER_CLUB_ID) + 1,
  );

  // ── 1) Transfer / NFS / Shock Bargain / AI Youth Spoiler ──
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
    newItems.push({
      id: `${genKey}-transfer-nfs`,
      round,
      competition,
      category: 'transfer_spoiler',
      sourceLabel: '이적시장 속보',
      headline: `[단독] ${target.clubName}(${target.rank}위) 추락… 핵심 에이스 ${target.ace.name} NFS 흔들린다`,
      body: `${nextWinRound}R 이적시장 개장을 앞두고 성적 부진에 빠진 ${target.clubName}의 핵심 에이스 ${target.ace.name}(OVR ${target.ace.ovr})에 대한 협상 문이 열릴 조짐입니다. 구단 보드진 내부에서도 급매·대형 딜 검토설이 흘러나오고 있습니다.`,
      spoilerTag: `${nextWinRound}R 이적창 · ${target.clubName} NFS 해제 유력`,
    });
  } else {
    // Spotlight either a rising AI youngster or a retiring veteran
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
      newItems.push({
        id: `${genKey}-retire`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        headline: `"라스트 댄스" ${vet.clubName} 베테랑 ${vet.player.name}(${getPlayerAge(vet.player)}세), 올 시즌 끝으로 은퇴 시사`,
        body: `${vet.player.name}가 현지 인터뷰에서 이번 시즌을 끝으로 축구화를 벗겠다는 뜻을 밝혔습니다. 이에 따라 이적시장 매물에서도 제외됩니다.`,
        spoilerTag: `은퇴 예정 · 이적 불가`,
      });
    } else if (aiYoungStars.length > 0) {
      const star = pick(aiYoungStars.slice(0, 6), `${genKey}-aiyouth`);
      newItems.push({
        id: `${genKey}-aiyouth`,
        round,
        competition,
        category: 'media',
        sourceLabel: outlet,
        headline: `유럽이 주목하는 ${getPlayerAge(star.player)}세 신성 ${star.player.name}(${star.clubName}), 차세대 슈퍼스타 예약`,
        body: `${star.clubName}의 어린 재능 ${star.player.name}(OVR ${star.player.ovr})이 연일 인상적인 경기력을 선보이며 빅클럽 스카우트들의 레이더망을 뜨겁게 달구고 있습니다.`,
        spoilerTag: `차기 시즌 폭풍 성장 후보`,
      });
    }
  }

  // ── 2) Training Ground / Awakening Hint ──
  const premonitionPlayers = validSquad.filter((p) => Boolean(awakeningPremonitions[p.id]) && !p.awakening);
  const nearPremonitionPlayers = validSquad.filter(
    (p) =>
      focusedDevelopmentPlayerIds.includes(p.id) &&
      !p.awakening &&
      !awakeningPremonitions[p.id] &&
      (awakeningProgressByPlayerId[p.id] ?? 0) >= 68,
  );
  const megaAwakened = validSquad.find((p) => p.awakening && p.awakening.ovrGain >= 8);

  if (premonitionPlayers.length > 0) {
    const p = premonitionPlayers[0];
    newItems.push({
      id: `${genKey}-train-prem`,
      round,
      competition,
      category: 'training',
      sourceLabel: '훈련장 리포트',
      headline: `⚡ ${p.name}, 훈련장 완벽 장악… "언제든 각성 폭발 직전"`,
      body: `코칭스태프에 따르면 잠재력이 꿈틀대고 있는 ${p.name}(OVR ${p.ovr})이 강팀전이나 결정적 무대에서 한 방을 터뜨리면 초대형 도약이 임박한 상태입니다.`,
      spoilerTag: `⚡꿈틀 활성 · 선발 기용 & 시너지 4선+ 유지`,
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
      headline: `[훈련장 비하인드] ${p.name}, 집중 육성 숙련도 ${pct}% 돌파`,
      body: `${userClubName} 훈련장에서 ${p.name}의 날카로운 움직임이 화제입니다. 주포지션과 시너지 4선 이상을 유지하면 곧 ⚡잠재력 꿈틀 전조가 열릴 전망입니다.`,
      spoilerTag: `육성 ${pct}% · ⚡꿈틀 임박`,
    });
  } else if (megaAwakened && round % 3 === 1) {
    newItems.push({
      id: `${genKey}-train-mega`,
      round,
      competition,
      category: 'training',
      sourceLabel: outlet,
      headline: `🔥 "+${megaAwakened.awakening!.ovrGain} 초대박 각성" ${megaAwakened.name}, 유럽 최고의 육성 성공작`,
      body: `OVR ${megaAwakened.awakening!.originalOvr}에서 ${megaAwakened.ovr}로 급성장한 ${megaAwakened.name}을 두고 현지 언론은 "${userClubName} 감독의 안목이 유럽 이적시장을 뒤흔들었다"고 극찬했습니다.`,
      spoilerTag: `대각성 +${megaAwakened.awakening!.ovrGain} · 오프시즌 유지비 50% 감면 대상`,
    });
  }

  // ── 3) Tactical Exposure & Big-Match Reaction ──
  const exposure = evaluateTacticalExposure({
    history: tacticalAdaptation?.history ?? [],
    formation,
    tactic: activeTactic,
  });

  if (exposure.tier === 'danger' || exposure.tier === 'warning') {
    const tacName = TACTICS[activeTactic]?.name ?? activeTactic;
    newItems.push({
      id: `${genKey}-tactics-exp`,
      round,
      competition,
      category: 'tactics',
      sourceLabel: '전술 분석칼럼',
      headline:
        exposure.tier === 'danger'
          ? `⚠️ "패턴이 완전히 읽혔다"… 상대 감독들, ${userClubName}의 ${formation}·${tacName} 맞춤 파훼 준비`
          : `🔍 리그 분석관들, ${userClubName}의 반복되는 ${formation} (${tacName}) 전개 집중 연구`,
      body: `최근 ${exposure.consecutiveExactStreak}경기 연속 동일 전술이 이어지면서 강팀 감독들이 하프타임 전부터 맞춤형 카운터 전술을 꺼내 들 가능성이 커졌습니다.`,
      spoilerTag: `전술 노출도 ${Math.round(exposure.exposureScore)} · 포메이션/전술 변주 권장`,
    });
  } else if (lastUserMatch) {
    const isHome = lastUserMatch.homeTeamId === USER_CLUB_ID;
    const uGoals = isHome ? lastUserMatch.homeGoals : lastUserMatch.awayGoals;
    const oGoals = isHome ? lastUserMatch.awayGoals : lastUserMatch.homeGoals;
    const oppId = isHome ? lastUserMatch.awayTeamId : lastUserMatch.homeTeamId;
    const oppName = clubsById.get(oppId)?.name ?? '상대 팀';
    const oppRank = standings.findIndex((r) => r.teamId === oppId) + 1;

    if (uGoals > oGoals && oppRank > 0 && oppRank <= 6) {
      newItems.push({
        id: `${genKey}-tactics-win`,
        round,
        competition,
        category: 'tactics',
        sourceLabel: outlet,
        headline: `"명장의 수싸움" ${userClubName}, 상위권 라이벌 ${oppName} ${uGoals}-${oGoals} 제압`,
        body: `치밀한 경기 운영과 터치라인 지휘로 ${oppName}의 공세를 무력화했습니다. MOM ${lastUserMatch.momPlayerName}(평점 ${lastUserMatch.momRating.toFixed(1)})의 활약이 빛났습니다.`,
        spoilerTag: `빅매치 승리 · 팀 사기 상승`,
      });
    }
  }

  // ── 4) Realistic Fan Community Reactions (베댓 톤) ──
  const comments: NewsCommunityComment[] = [];
  let commHeadline = `${userClubName} ${round}R 경기 후 팬 커뮤니티 실시간 베댓`;
  let commBody = `현재 리그 ${userRank}위 · 팬덤 여론 요약`;

  // Check adapting signing slump first (juicy realistic criticism!)
  const adaptingPlayers = validSquad.filter((p) => (playerAdaptationMatches[p.id] ?? 0) > 0);
  const adaptingSlump = adaptingPlayers.find((p) => {
    const r = lastUserMatch?.playerRatings.find((pr) => pr.playerId === p.id);
    return r && r.rating <= 6.6 && r.goals === 0 && r.assists === 0;
  });

  // Check hot Ballon d'Or form star
  const hotStar = validSquad
    .map((p) => ({ p, st: allPlayerStats[p.id] }))
    .filter((x) => x.st && x.st.appearances >= 6 && x.st.avgRating >= 7.55)
    .sort((a, b) => (b.st?.avgRating ?? 0) - (a.st?.avgRating ?? 0))[0];

  // Check aging veteran
  const agingVet = validSquad.find((p) => !p.isLegend && getPlayerAge(p) >= 34 && p.stamina <= 75);

  if (adaptingSlump) {
    const rem = playerAdaptationMatches[adaptingSlump.id] ?? 1;
    commHeadline = `💬 [팬 커뮤 화제] "${adaptingSlump.name}, 저 돈 주고 데려왔는데 적응기 언제 끝나냐"`;
    commBody = `신규 영입생 ${adaptingSlump.name}의 초반 침묵을 두고 팬 커뮤니티에서 갑론을박이 벌어지고 있습니다.`;
    comments.push(
      {
        author: pick(COMMUNITY_HANDLES, `${genKey}-c1`),
        text: `아니 그 돈 주고 데려왔는데 패스가 다 따로 노네 ㅋㅋ 아직 적응기 ${rem}경기 남았다니까 참고 기다린다`,
        likes: 142 + (stableHash(`${genKey}-l1`) % 180),
      },
      {
        author: pick(COMMUNITY_HANDLES, `${genKey}-c2`),
        text: `솔직히 폼만 올라오면 클래스는 확실함. 시너지만 풀리면 1인분 무조건 한다`,
        likes: 88 + (stableHash(`${genKey}-l2`) % 95),
      },
    );
  } else if (lastUserMatch) {
    const isHome = lastUserMatch.homeTeamId === USER_CLUB_ID;
    const uGoals = isHome ? lastUserMatch.homeGoals : lastUserMatch.awayGoals;
    const oGoals = isHome ? lastUserMatch.awayGoals : lastUserMatch.homeGoals;
    const oppId = isHome ? lastUserMatch.awayTeamId : lastUserMatch.homeTeamId;
    const oppName = clubsById.get(oppId)?.name ?? '상대';

    if (uGoals >= oGoals + 3) {
      commHeadline = `💬 [커뮤 난리남] "${oppName} 상대로 ${uGoals}-${oGoals} 폭격, 이거 진짜 우승 폼 아니냐?"`;
      commBody = `화끈한 대승 직후 팬 게시판에 찬사가 쏟아지고 있습니다.`;
      comments.push(
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-w1`),
          text: `${lastUserMatch.momPlayerName} 오늘 미쳤다 진짜 ㅋㅋㅋ 발롱도르 줘야 되는 거 아니냐`,
          likes: 210 + (stableHash(`${genKey}-wl1`) % 220),
        },
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-w2`),
          text: `이 전술에 이 시너지면 유럽 어느 팀이랑 붙어도 안 밀릴 듯 ㄷㄷ`,
          likes: 124 + (stableHash(`${genKey}-wl2`) % 110),
        },
      );
    } else if (uGoals < oGoals) {
      commHeadline = `💬 [커뮤 들썩] "${oppName}전 ${uGoals}-${oGoals} 패배… 감독님 전술 변화 필요합니다"`;
      commBody = `아쉬운 패배에 팬덤의 날카로운 피드백이 이어졌습니다.`;
      comments.push(
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-d1`),
          text: `상대가 우리 패턴 다 읽고 나온 느낌인데 하프타임에 라인업 좀 흔들지 ㅠㅠ`,
          likes: 135 + (stableHash(`${genKey}-dl1`) % 140),
        },
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-d2`),
          text: `아직 시즌 길다. 다음 라운드 로테이션 돌리고 반등 가자!`,
          likes: 76 + (stableHash(`${genKey}-dl2`) % 80),
        },
      );
    } else if (hotStar) {
      commHeadline = `💬 [커뮤 베댓] "${hotStar.p.name} 평점 ${hotStar.st!.avgRating.toFixed(2)}, 솔직히 올해 발롱도르 1순위"`;
      commBody = `에이스 ${hotStar.p.name}의 압도적 시즌 활약에 팬들의 극찬이 이어집니다.`;
      comments.push(
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-h1`),
          text: `${hotStar.p.name} 없으면 이 팀 어쩔 뻔했냐 ㅋㅋ 매 경기 캐리 머신`,
          likes: 185 + (stableHash(`${genKey}-hl1`) % 190),
        },
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-h2`),
          text: agingVet
            ? `근데 ${agingVet.name}(${getPlayerAge(agingVet)}세) 후반 가면 체력 훅 빠지더라. 세대교체 슬슬 준비해야 할 듯`
            : `이 페이스 유지해서 트레블까지 한 번에 가보자!`,
          likes: 94 + (stableHash(`${genKey}-hl2`) % 95),
        },
      );
    } else {
      comments.push(
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-n1`),
          text: `${oppName}전 ${uGoals}-${oGoals} 결과 깔끔하네. 현재 ${userRank}위면 흐름 나쁘지 않다`,
          likes: 64 + (stableHash(`${genKey}-nl1`) % 90),
        },
        {
          author: pick(COMMUNITY_HANDLES, `${genKey}-n2`),
          text: `훈련장 원석들도 슬슬 출전 시간 챙겨줘서 다음 시즌까지 대비해야 됨`,
          likes: 51 + (stableHash(`${genKey}-nl2`) % 70),
        },
      );
    }
  }

  if (comments.length > 0) {
    newItems.push({
      id: `${genKey}-community`,
      round,
      competition,
      category: 'community',
      sourceLabel: '팬 커뮤니티 베댓',
      headline: commHeadline,
      body: commBody,
      comments,
    });
  }

  const trimmedNew = newItems.slice(0, 4);
  const existing = prevFeed?.items ?? [];
  const merged = [...trimmedNew, ...existing].slice(0, MAX_STORED_NEWS_ITEMS);

  return {
    items: merged,
    lastGeneratedKey: genKey,
    unreadCount: Math.min(9, (prevFeed?.unreadCount ?? 0) + trimmedNew.length),
  };
}
