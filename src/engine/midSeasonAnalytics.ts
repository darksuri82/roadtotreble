import type {
  FaDramaShockEvent,
  GameState,
  SeasonState,
  TeamRatings,
  TitleOddsSnapshot,
} from '../types/game';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player, Position } from '../types/player';
import {
  formatDecimal1,
  formatOddsMultiplier,
  round1,
  round2,
} from '../utils/numberFormat';
import { getBoardTarget, isClubTier } from './clubTierEngine';
import { USER_CLUB_ID } from './matchEngine';
import {
  filterFirstHalfAcademyEvents,
  filterFirstHalfYouthMatchEvents,
} from './youthAcademyEngine';

export type MidSeasonGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface HomeAwaySplit {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface MidSeasonSpotlightYouth {
  playerId: string;
  playerName: string;
  position: Position;
  nationalityCode?: string;
  ovr: number;
  ovrGain: number;
  isBreakthrough: boolean;
  isFirstTeam: boolean;
  badgeLabel: string;
  subtitle: string;
}

export interface MidSeasonOddsShift {
  openOdds: number;
  currentOdds: number;
  openProbPct: number;
  currentProbPct: number;
  deltaProbPct: number;
  direction: 'up' | 'down' | 'flat';
  headline: string;
}

export interface MidSeasonClubSwingStory {
  clubId: string;
  clubName: string;
  shortName: string;
  primaryColor: string;
  isUser: boolean;
  expectedRank: number;
  actualRank: number;
  rankDelta: number; // positive for overachiever (expected - actual), positive drop for underachiever (actual - expected)
  won: number;
  drawn: number;
  lost: number;
  points: number;
  summary: string;
}

export interface MidSeasonSignatureMatch {
  round: number;
  opponentName: string;
  isHome: boolean;
  userGoals: number;
  oppGoals: number;
  outcome: 'W' | 'D' | 'L';
  tag: string;
  headline: string;
  scorersText: string;
}

export interface PositionDiagnostic {
  position: Position;
  label: string;
  starterCount: number;
  totalCount: number;
  avgStarterOvr: number;
  weakestStarterName: string | null;
  weakestStarterOvr: number | null;
  status: 'strong' | 'ok' | 'weak';
}

export interface MidSeasonReviewAnalytics {
  grade: MidSeasonGrade;
  userRank: number;
  leagueSize: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  ppg: number;
  goalsPerMatch: number;
  concededPerMatch: number;
  expectedRank: number;
  boardTargetLabel: string;
  boardStatus: 'exceeding' | 'on_track' | 'below';
  boardStatusText: string;
  managerComment: string;
  homeRecord: HomeAwaySplit;
  awayRecord: HomeAwaySplit;
  recentForm: Array<'W' | 'D' | 'L'>;
  longestUnbeaten: number;
  longestWinStreak: number;
  cleanSheets: number;
  teamAwards: {
    mvp: PlayerSeasonStats | null;
    topScorer: PlayerSeasonStats | null;
    topAssister: PlayerSeasonStats | null;
    spotlightYouth: MidSeasonSpotlightYouth | null;
  };
  oddsShift: MidSeasonOddsShift | null;
  leagueLandscape: {
    titleTop3: Array<{ rank: number; row: StandingRow; clubName: string; primaryColor: string }>;
    gap1To2: number;
    titleSummary: string;
    uclCutlineRank4: { row: StandingRow; clubName: string } | null;
    uclCutlineRank5: { row: StandingRow; clubName: string } | null;
    uclCutlineGap: number;
    userGapToTop4: number;
    relegationStartRank: number;
    relegationSafeRow: { rank: number; row: StandingRow; clubName: string } | null;
    relegationTopRow: { rank: number; row: StandingRow; clubName: string } | null;
    relegationGap: number;
    relegationZoneRows: Array<{ rank: number; row: StandingRow; clubName: string }>;
  };
  leagueLeaders: {
    topScorers: PlayerSeasonStats[];
    topAssisters: PlayerSeasonStats[];
    topRatings: PlayerSeasonStats[];
  };
  hotStories: {
    biggestOverachiever: MidSeasonClubSwingStory | null;
    biggestUnderachiever: MidSeasonClubSwingStory | null;
    signatureMatch: MidSeasonSignatureMatch | null;
  };
  winterStrategy: {
    positionDiagnostics: PositionDiagnostic[];
    priorityPosition: PositionDiagnostic | null;
    activeDramaHints: FaDramaShockEvent[];
    hasUpcomingSecondHalfDrama: boolean;
  };
}

function estimateClubOvr(club: Club): number {
  const att = Number.isFinite(club.att) ? club.att : 76;
  const mid = Number.isFinite(club.mid) ? club.mid : 76;
  const def = Number.isFinite(club.def) ? club.def : 76;
  return (att + mid + def) / 3;
}

export function computeMidSeasonGrade(
  rank: number,
  leagueSize: number,
  ppg: number,
): MidSeasonGrade {
  if (rank === 1 || ppg >= 2.25) return 'S';
  if (rank <= 4 || ppg >= 1.85) return 'A';
  if (rank <= Math.ceil(leagueSize * 0.45) || ppg >= 1.45) return 'B';
  if (rank <= Math.ceil(leagueSize * 0.72) || ppg >= 1.1) return 'C';
  return 'D';
}

function resolveBoardExpectation(
  expectedRank: number,
  actualRank: number,
  leagueSize: number,
  tierTarget: { rank: number; label: string } | null = null,
): {
  boardTargetLabel: string;
  boardStatus: 'exceeding' | 'on_track' | 'below';
  boardStatusText: string;
} {
  let targetRank = 10;
  let boardTargetLabel = '중위권 안착';
  if (expectedRank <= 2) {
    targetRank = 2;
    boardTargetLabel = '우승 경쟁 (TOP 2)';
  } else if (expectedRank <= 5) {
    targetRank = 4;
    boardTargetLabel = '챔피언스리그 (TOP 4)';
  } else if (expectedRank <= Math.ceil(leagueSize * 0.45)) {
    targetRank = Math.ceil(leagueSize * 0.45);
    boardTargetLabel = '유럽 대항전 상위권';
  } else if (expectedRank <= Math.ceil(leagueSize * 0.72)) {
    targetRank = Math.ceil(leagueSize * 0.65);
    boardTargetLabel = '안정적 중위권';
  } else {
    targetRank = leagueSize - 3;
    boardTargetLabel = '1부 잔류 확보';
  }

  // v12.89: tier careers are judged on the target the board set at the start of the career
  if (tierTarget) {
    targetRank = tierTarget.rank;
    boardTargetLabel = tierTarget.label;
  }

  const diff = expectedRank - actualRank;
  if (actualRank <= targetRank && (diff >= 2 || actualRank === 1)) {
    return {
      boardTargetLabel,
      boardStatus: 'exceeding',
      boardStatusText:
        diff > 0
          ? `예상 순위(${expectedRank}위) 대비 +${diff}계단 초과 달성`
          : `선두 질주로 구단주 기대치 완벽 초과`,
    };
  }
  if (actualRank <= targetRank + 1) {
    return {
      boardTargetLabel,
      boardStatus: 'on_track',
      boardStatusText: `구단주 목표(${boardTargetLabel}) 순항 중`,
    };
  }
  return {
    boardTargetLabel,
    boardStatus: 'below',
    boardStatusText: `목표(${boardTargetLabel}) 대비 ${actualRank - targetRank}계단 하회 — 반등 필요`,
  };
}

function buildManagerComment(
  grade: MidSeasonGrade,
  userRank: number,
  boardStatus: 'exceeding' | 'on_track' | 'below',
  gap1To2: number,
): string {
  if (grade === 'S') {
    return userRank === 1
      ? gap1To2 >= 5
        ? `전반기 선두 독주 체제를 구축했습니다! 겨울 이적시장에서 스쿼드 뎁스만 보강하면 리그 우승과 트레블 경쟁을 주도할 수 있습니다.`
        : `선두를 지키며 최고의 전반기를 보냈습니다. 추격권과의 격차를 벌리기 위한 승부처 겨울 보강이 핵심입니다.`
      : `압도적인 승점 페이스로 우승 레이스 최전선에 섰습니다. 후반기 맞대결 한 경기면 선두 탈환이 눈앞입니다.`;
  }
  if (grade === 'A') {
    return boardStatus === 'exceeding'
      ? `예상을 뛰어넘는 상위권 돌풍으로 전반기를 마쳤습니다. 겨울 이적시장에서 약점 포지션을 채우면 우승권 도전도 현실이 됩니다.`
      : `탄탄한 TOP 4 경쟁력을 입증했습니다. 빡빡한 후반기 일정과 유럽 대항전을 대비해 즉시 전력감을 영입할 타이밍입니다.`;
  }
  if (grade === 'B') {
    return `안정적인 흐름으로 반환점을 돌았습니다. 겨울 바겐세일·단기 임대를 전략적으로 활용하면 후반기 TOP 4 진입이 충분히 가능합니다.`;
  }
  if (grade === 'C') {
    return `승점 기복이 아쉬웠던 전반기였습니다. 전술 정비와 함께 겨울 이적시장에서 핵심 포지션 보강으로 분위기를 반전시켜야 합니다.`;
  }
  return `위기의 전반기를 보냈습니다. 단기 임대·바겐세일·유스 콜업 등 즉각적인 반전 카드로 후반기 대반격을 노려야 할 시점입니다.`;
}

function computeHomeAwayAndStreaks(matches: readonly MatchResult[]): {
  homeRecord: HomeAwaySplit;
  awayRecord: HomeAwaySplit;
  recentForm: Array<'W' | 'D' | 'L'>;
  longestUnbeaten: number;
  longestWinStreak: number;
  cleanSheets: number;
} {
  const home: HomeAwaySplit = {
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    points: 0,
    goalsFor: 0,
    goalsAgainst: 0,
  };
  const away: HomeAwaySplit = {
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    points: 0,
    goalsFor: 0,
    goalsAgainst: 0,
  };
  let curUnbeaten = 0;
  let longestUnbeaten = 0;
  let curWin = 0;
  let longestWinStreak = 0;
  let cleanSheets = 0;
  const results: Array<'W' | 'D' | 'L'> = [];

  for (const m of matches) {
    const isHome = m.homeTeamId === USER_CLUB_ID;
    const ug = isHome ? m.homeGoals : m.awayGoals;
    const og = isHome ? m.awayGoals : m.homeGoals;
    const target = isHome ? home : away;
    target.played += 1;
    target.goalsFor += ug;
    target.goalsAgainst += og;
    if (og === 0) cleanSheets += 1;

    if (ug > og) {
      target.won += 1;
      target.points += 3;
      curWin += 1;
      curUnbeaten += 1;
      results.push('W');
    } else if (ug === og) {
      target.drawn += 1;
      target.points += 1;
      curWin = 0;
      curUnbeaten += 1;
      results.push('D');
    } else {
      target.lost += 1;
      curWin = 0;
      curUnbeaten = 0;
      results.push('L');
    }
    if (curWin > longestWinStreak) longestWinStreak = curWin;
    if (curUnbeaten > longestUnbeaten) longestUnbeaten = curUnbeaten;
  }

  return {
    homeRecord: home,
    awayRecord: away,
    recentForm: results.slice(-5),
    longestUnbeaten,
    longestWinStreak,
    cleanSheets,
  };
}

function selectSignatureMatch(
  matches: readonly MatchResult[],
  clubsById: Map<string, Club>,
): MidSeasonSignatureMatch | null {
  if (matches.length === 0) return null;

  let bestMatch: MatchResult | null = null;
  let bestScore = -999;

  for (const m of matches) {
    const isHome = m.homeTeamId === USER_CLUB_ID;
    const ug = isHome ? m.homeGoals : m.awayGoals;
    const og = isHome ? m.awayGoals : m.homeGoals;
    const diff = ug - og;
    const totalGoals = ug + og;
    const lateGoalBonus = (m.events ?? []).some(
      (ev) => ev.type === 'goal' && ev.minute >= 85 && ev.teamId === USER_CLUB_ID,
    )
      ? 2.2
      : 0;
    const score =
      (diff > 0 ? 10 : diff === 0 ? 3 : -4) +
      diff * 2.8 +
      totalGoals * 0.9 +
      lateGoalBonus;
    if (score > bestScore) {
      bestScore = score;
      bestMatch = m;
    }
  }

  if (!bestMatch) return null;
  const isHome = bestMatch.homeTeamId === USER_CLUB_ID;
  const oppId = isHome ? bestMatch.awayTeamId : bestMatch.homeTeamId;
  const oppName = clubsById.get(oppId)?.name ?? oppId;
  const ug = isHome ? bestMatch.homeGoals : bestMatch.awayGoals;
  const og = isHome ? bestMatch.awayGoals : bestMatch.homeGoals;
  const diff = ug - og;
  const outcome: 'W' | 'D' | 'L' = diff > 0 ? 'W' : diff === 0 ? 'D' : 'L';

  const hasLateWinner =
    outcome === 'W' &&
    diff === 1 &&
    (bestMatch.events ?? []).some(
      (ev) => ev.type === 'goal' && ev.minute >= 85 && ev.teamId === USER_CLUB_ID,
    );

  const tag =
    diff >= 3
      ? '전반기 최다 득점차 대승'
      : hasLateWinner
        ? '후반 막판 극장 승리'
        : ug + og >= 5 && outcome === 'W'
          ? '전반기 최고의 난타전 명승부'
          : outcome === 'W'
            ? '전반기 베스트 매치'
            : '전반기 치열한 접전';

  const userGoalEvents = (bestMatch.events ?? []).filter(
    (ev) => ev.type === 'goal' && ev.teamId === USER_CLUB_ID,
  );
  const scorerCounts = new Map<string, number>();
  for (const ev of userGoalEvents) {
    const name = ev.scorerName || '득점';
    scorerCounts.set(name, (scorerCounts.get(name) ?? 0) + 1);
  }
  const scorersText =
    scorerCounts.size > 0
      ? Array.from(scorerCounts.entries())
          .map(([name, cnt]) => (cnt > 1 ? `${name}(${cnt})` : name))
          .slice(0, 4)
          .join(', ')
      : ug > 0
        ? `${ug}득점 합작`
        : '무득점 접전';

  return {
    round: bestMatch.round,
    opponentName: oppName,
    isHome,
    userGoals: ug,
    oppGoals: og,
    outcome,
    tag,
    headline: `${bestMatch.round}R ${isHome ? 'vs' : '@'} ${oppName} ${ug}-${og}`,
    scorersText,
  };
}

function resolveSpotlightYouth(
  season: SeasonState,
  squadPlayers: readonly Player[],
): MidSeasonSpotlightYouth | null {
  const firstTeamYouth = squadPlayers.filter((p) => p.isHomegrownYouth);
  const myStats = season.allPlayerStats ?? {};
  const seasonNum = season.seasonNumber ?? 1;
  const midRound = season.transferWindows?.[0] ?? Math.floor((season.totalRounds || 38) / 2);
  const midEvents = filterFirstHalfAcademyEvents(season.academyGrowthEvents, seasonNum);
  const firstHalfMatchEvents = filterFirstHalfYouthMatchEvents(
    season.youthMatchGrowthEvents,
    seasonNum,
    midRound,
  );
  const firstHalfGainByPlayerId = new Map<string, number>();
  for (const ev of firstHalfMatchEvents) {
    firstHalfGainByPlayerId.set(
      ev.playerId,
      (firstHalfGainByPlayerId.get(ev.playerId) ?? 0) + ev.ovrDelta,
    );
  }
  const academyYouth = season.academyYouth ?? [];

  // 1) Prioritize first-team youth with current-season first-half match growth or active appearances
  const topFirstTeam = [...firstTeamYouth].sort((a, b) => {
    const gainA = firstHalfGainByPlayerId.get(a.id) ?? (a.youthInSeasonOvrGain ?? 0);
    const gainB = firstHalfGainByPlayerId.get(b.id) ?? (b.youthInSeasonOvrGain ?? 0);
    if (gainB !== gainA) return gainB - gainA;
    const expDiff = (b.youthMatchExp ?? 0) - (a.youthMatchExp ?? 0);
    if (Math.abs(expDiff) > 0.1) return expDiff;
    const ratingA = myStats[a.id]?.avgRating ?? 0;
    const ratingB = myStats[b.id]?.avgRating ?? 0;
    return ratingB - ratingA || b.ovr - a.ovr;
  })[0];

  const topMidEvent = [...midEvents].sort(
    (a, b) =>
      Number(b.isBreakthrough) - Number(a.isBreakthrough) ||
      b.ovrDelta - a.ovrDelta ||
      b.newOvr - a.newOvr,
  )[0];

  if (
    topFirstTeam &&
    ((firstHalfGainByPlayerId.get(topFirstTeam.id) ?? (topFirstTeam.youthInSeasonOvrGain ?? 0)) > 0 ||
      (myStats[topFirstTeam.id]?.appearances ?? 0) >= 3)
  ) {
    const st = myStats[topFirstTeam.id];
    const gain =
      firstHalfGainByPlayerId.get(topFirstTeam.id) ??
      (topFirstTeam.youthInSeasonOvrGain ?? 0);
    const apps = st?.appearances ?? 0;
    return {
      playerId: topFirstTeam.id,
      playerName: topFirstTeam.name,
      position: topFirstTeam.position,
      nationalityCode: topFirstTeam.nationalityCode,
      ovr: topFirstTeam.ovr,
      ovrGain: gain,
      isBreakthrough: gain >= 2,
      isFirstTeam: true,
      badgeLabel: gain > 0 ? `1군 실전 성장 +${gain}` : '1군 활약 성골 유스',
      subtitle:
        apps > 0
          ? `${apps}경기 · ${st?.goals ?? 0}G ${st?.assists ?? 0}A · 평점 ${(st?.avgRating ?? 6.5).toFixed(2)}`
          : `1군 합류 · 현재 OVR ${topFirstTeam.ovr}`,
    };
  }

  if (topMidEvent) {
    const yObj = academyYouth.find((y) => y.id === topMidEvent.playerId);
    return {
      playerId: topMidEvent.playerId,
      playerName: topMidEvent.playerName,
      position: topMidEvent.position,
      nationalityCode: yObj?.nationalityCode,
      ovr: topMidEvent.newOvr,
      ovrGain: topMidEvent.ovrDelta,
      isBreakthrough: topMidEvent.isBreakthrough,
      isFirstTeam: false,
      badgeLabel: topMidEvent.isBreakthrough
        ? `초신성 급부상 +${topMidEvent.ovrDelta}`
        : `아카데미 성장 +${topMidEvent.ovrDelta}`,
      subtitle: topMidEvent.reportLine,
    };
  }

  if (topFirstTeam) {
    return {
      playerId: topFirstTeam.id,
      playerName: topFirstTeam.name,
      position: topFirstTeam.position,
      nationalityCode: topFirstTeam.nationalityCode,
      ovr: topFirstTeam.ovr,
      ovrGain: 0,
      isBreakthrough: false,
      isFirstTeam: true,
      badgeLabel: '1군 성골 유스',
      subtitle: `1군 스쿼드 소속 · OVR ${topFirstTeam.ovr}`,
    };
  }

  const bestAcademy = [...academyYouth].sort((a, b) => b.ovr - a.ovr)[0];
  if (bestAcademy) {
    const hadCurrentMidBreakthrough = midEvents.some(
      (e) => e.playerId === bestAcademy.id && e.isBreakthrough,
    );
    return {
      playerId: bestAcademy.id,
      playerName: bestAcademy.name,
      position: bestAcademy.position,
      nationalityCode: bestAcademy.nationalityCode,
      ovr: bestAcademy.ovr,
      ovrGain: 0,
      isBreakthrough: hadCurrentMidBreakthrough,
      isFirstTeam: false,
      badgeLabel: '아카데미 주목 유망주',
      subtitle: `€0 상시 콜업 대기 · 현재 OVR ${bestAcademy.ovr}`,
    };
  }

  return null;
}

function computeOddsShift(
  titleHistory: readonly TitleOddsSnapshot[],
): MidSeasonOddsShift | null {
  if (titleHistory.length === 0) return null;
  const firstSnap = titleHistory[0];
  const lastSnap = titleHistory[titleHistory.length - 1];
  const openUser = firstSnap?.entries.find((e) => e.isUser);
  const curUser = lastSnap?.entries.find((e) => e.isUser);
  if (!openUser || !curUser) return null;

  const deltaProbPct = round1(curUser.probabilityPct - openUser.probabilityPct);
  const direction: 'up' | 'down' | 'flat' =
    deltaProbPct >= 1.0 ? 'up' : deltaProbPct <= -1.0 ? 'down' : 'flat';

  let headline = `개막 대비 우승 배당 유지 (${formatOddsMultiplier(openUser.decimalOdds)} → ${formatOddsMultiplier(curUser.decimalOdds)})`;
  if (direction === 'up') {
    headline =
      deltaProbPct >= 10
        ? `우승 후보 급부상! 개막 ${formatOddsMultiplier(openUser.decimalOdds)} → 현재 ${formatOddsMultiplier(curUser.decimalOdds)} (+${formatDecimal1(deltaProbPct)}%p)`
        : `우승 확률 상승! 개막 ${formatOddsMultiplier(openUser.decimalOdds)} → 현재 ${formatOddsMultiplier(curUser.decimalOdds)} (+${formatDecimal1(deltaProbPct)}%p)`;
  } else if (direction === 'down') {
    headline = `개막 대비 우승 배당 하락: ${formatOddsMultiplier(openUser.decimalOdds)} → ${formatOddsMultiplier(curUser.decimalOdds)} (${formatDecimal1(deltaProbPct)}%p)`;
  }

  return {
    openOdds: openUser.decimalOdds,
    currentOdds: curUser.decimalOdds,
    openProbPct: openUser.probabilityPct,
    currentProbPct: curUser.probabilityPct,
    deltaProbPct,
    direction,
    headline,
  };
}

function computePositionDiagnostics(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): { positionDiagnostics: PositionDiagnostic[]; priorityPosition: PositionDiagnostic | null } {
  const posMeta: Array<{ position: Position; label: string }> = [
    { position: 'GK', label: '골키퍼 (GK)' },
    { position: 'DF', label: '수비진 (DF)' },
    { position: 'MF', label: '미드필드 (MF)' },
    { position: 'FW', label: '공격진 (FW)' },
  ];

  const validStarters = starters.filter((p): p is Player => p !== null);
  const validAll = [...validStarters, ...bench.filter((p): p is Player => p !== null)];

  const overallAvg =
    validStarters.length > 0
      ? validStarters.reduce((acc, p) => acc + p.ovr, 0) / validStarters.length
      : 78;

  const diagnostics: PositionDiagnostic[] = posMeta.map(({ position, label }) => {
    const posStarters = validStarters.filter((p) => p.position === position);
    const posAll = validAll.filter((p) => p.position === position);
    const avgStarterOvr =
      posStarters.length > 0
        ? round1(posStarters.reduce((acc, p) => acc + p.ovr, 0) / posStarters.length)
        : 0;
    const weakest = [...posStarters].sort((a, b) => a.ovr - b.ovr)[0] ?? null;
    const status: 'strong' | 'ok' | 'weak' =
      posStarters.length === 0 || avgStarterOvr <= overallAvg - 2.0
        ? 'weak'
        : avgStarterOvr >= overallAvg + 1.5
          ? 'strong'
          : 'ok';

    return {
      position,
      label,
      starterCount: posStarters.length,
      totalCount: posAll.length,
      avgStarterOvr,
      weakestStarterName: weakest?.name ?? null,
      weakestStarterOvr: weakest?.ovr ?? null,
      status,
    };
  });

  const priorityPosition =
    [...diagnostics].sort((a, b) => a.avgStarterOvr - b.avgStarterOvr)[0] ?? null;

  return { positionDiagnostics: diagnostics, priorityPosition };
}

/**
 * Pure analytics builder for the Broadcast Mid-Season Review Modal.
 * Safely handles both 18-team (Bundesliga) and 20-team leagues, as well as legacy saves.
 */
export function buildMidSeasonReviewAnalytics(params: {
  state: GameState;
  ratings: TeamRatings;
  titleOddsHistory: readonly TitleOddsSnapshot[];
}): MidSeasonReviewAnalytics | null {
  const { state, ratings, titleOddsHistory } = params;
  const season = state.season;
  if (!season) return null;

  const clubs = season.clubs ?? [];
  const standings = season.standings ?? [];
  const leagueSize = Math.max(clubs.length, standings.length, 1);

  const clubsById = new Map<string, Club>();
  for (const c of clubs) clubsById.set(c.id, c);

  const rankById = new Map<string, number>();
  standings.forEach((r, idx) => rankById.set(r.teamId, idx + 1));

  // Pre-season expected rank by club OVR
  const expectedOrder = [...clubs]
    .map((club) => ({
      club,
      ovr: club.id === USER_CLUB_ID ? ratings.ovr : estimateClubOvr(club),
    }))
    .sort((a, b) => b.ovr - a.ovr || a.club.name.localeCompare(b.club.name));
  const expectedRankById = new Map<string, number>();
  expectedOrder.forEach((item, idx) => expectedRankById.set(item.club.id, idx + 1));

  const userRank = rankById.get(USER_CLUB_ID) ?? 1;
  const expectedRank = expectedRankById.get(USER_CLUB_ID) ?? Math.ceil(leagueSize / 2);
  const userRow = standings.find((r) => r.teamId === USER_CLUB_ID);
  const played = userRow?.played ?? season.currentRound;
  const won = userRow?.won ?? 0;
  const drawn = userRow?.drawn ?? 0;
  const lost = userRow?.lost ?? 0;
  const goalsFor = userRow?.goalsFor ?? 0;
  const goalsAgainst = userRow?.goalsAgainst ?? 0;
  const goalDiff = userRow?.goalDifference ?? goalsFor - goalsAgainst;
  const points = userRow?.points ?? 0;
  const ppg = played > 0 ? round2(points / played) : 0;
  const goalsPerMatch = played > 0 ? round2(goalsFor / played) : 0;
  const concededPerMatch = played > 0 ? round2(goalsAgainst / played) : 0;

  const grade = computeMidSeasonGrade(userRank, leagueSize, ppg);
  const { boardTargetLabel, boardStatus, boardStatusText } = resolveBoardExpectation(
    expectedRank,
    userRank,
    leagueSize,
    isClubTier(state.clubTier) && !state.storyMode
      ? getBoardTarget(state.clubTier, season.leagueId)
      : null,
  );

  const leaderRow = standings[0];
  const secondRow = standings[1];
  const gap1To2 =
    leaderRow && secondRow ? Math.max(0, leaderRow.points - secondRow.points) : 0;

  const managerComment = buildManagerComment(grade, userRank, boardStatus, gap1To2);
  const {
    homeRecord,
    awayRecord,
    recentForm,
    longestUnbeaten,
    longestWinStreak,
    cleanSheets,
  } = computeHomeAwayAndStreaks(season.userMatchHistory ?? []);

  // Team 4 Mini-Awards
  const squadPlayers = [...state.starters, ...state.bench].filter(
    (p): p is Player => p !== null,
  );
  const allStatsList = Object.values(season.allPlayerStats ?? {});
  const myStats = allStatsList.filter(
    (s) => s.teamId === USER_CLUB_ID && s.appearances >= 1,
  );
  const minTeamApps = Math.max(1, Math.floor(played * 0.3));
  const qualifiedMyStats = myStats.filter((s) => s.appearances >= minTeamApps);
  const ratingPoolMy = qualifiedMyStats.length > 0 ? qualifiedMyStats : myStats;

  const teamMvp =
    [...ratingPoolMy].sort(
      (a, b) =>
        b.avgRating - a.avgRating ||
        b.goals + b.assists - (a.goals + a.assists),
    )[0] ?? null;
  const teamTopScorer =
    [...myStats].sort(
      (a, b) =>
        b.goals - a.goals || b.assists - a.assists || b.avgRating - a.avgRating,
    )[0] ?? null;
  const teamTopAssister =
    [...myStats].sort(
      (a, b) =>
        b.assists - a.assists || b.goals - a.goals || b.avgRating - a.avgRating,
    )[0] ?? null;
  const spotlightYouth = resolveSpotlightYouth(season, squadPlayers);

  // League Landscape (supports both 18-team & 20-team leagues safely)
  const titleTop3 = standings.slice(0, 3).map((row, idx) => {
    const c = clubsById.get(row.teamId);
    return {
      rank: idx + 1,
      row,
      clubName: row.teamId === USER_CLUB_ID ? state.userClub.name : (c?.name ?? row.teamId),
      primaryColor: c?.primaryColor || '#38bdf8',
    };
  });

  const titleSummary =
    gap1To2 === 0
      ? '1·2위 동점 승점! 숨 막히는 선두 각축전'
      : gap1To2 <= 3
        ? `선두와 2위 승점 ${gap1To2}점 차 초접전 우승 레이스`
        : gap1To2 <= 6
          ? `${titleTop3[0]?.clubName ?? '선두'} 승점 ${gap1To2}점 우세 속 추격전`
          : `${titleTop3[0]?.clubName ?? '선두'} 승점 ${gap1To2}점 차 압도적 선두 독주`;

  const rank4Row = standings[3] ?? null;
  const rank5Row = standings[4] ?? null;
  const uclCutlineGap =
    rank4Row && rank5Row ? Math.max(0, rank4Row.points - rank5Row.points) : 0;
  const userGapToTop4 = rank4Row ? points - rank4Row.points : 0;

  const relegationStartRank = leagueSize <= 18 ? 16 : 18;
  const safeIdx = Math.max(0, relegationStartRank - 2);
  const relTopIdx = Math.max(0, relegationStartRank - 1);
  const safeRow = standings[safeIdx] ?? null;
  const relTopRow = standings[relTopIdx] ?? null;
  const relegationGap =
    safeRow && relTopRow ? Math.max(0, safeRow.points - relTopRow.points) : 0;
  const relegationZoneRows = standings.slice(relTopIdx).map((row, i) => ({
    rank: relegationStartRank + i,
    row,
    clubName:
      row.teamId === USER_CLUB_ID
        ? state.userClub.name
        : (clubsById.get(row.teamId)?.name ?? row.teamId),
  }));

  // League Individual Title Races TOP 3
  const activeLeagueStats = allStatsList.filter((s) => s.appearances >= 1);
  const minLeagueRatingApps = Math.max(1, Math.floor(played * 0.45));
  const leagueRatingPool = activeLeagueStats.filter(
    (s) => s.appearances >= minLeagueRatingApps,
  );
  const topScorers = [...activeLeagueStats]
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.avgRating - a.avgRating)
    .slice(0, 3);
  const topAssisters = [...activeLeagueStats]
    .sort((a, b) => b.assists - a.assists || b.goals - a.goals || b.avgRating - a.avgRating)
    .slice(0, 3);
  const topRatings = [...(leagueRatingPool.length >= 3 ? leagueRatingPool : activeLeagueStats)]
    .sort((a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists))
    .slice(0, 3);

  // Hot Stories (Overachiever, Underachiever Big Club, Signature Match)
  const clubSwings = standings
    .map((row, idx) => {
      const actualRank = idx + 1;
      const club = clubsById.get(row.teamId);
      if (!club) return null;
      const expRank = expectedRankById.get(club.id) ?? actualRank;
      return {
        club,
        row,
        actualRank,
        expectedRank: expRank,
        jump: expRank - actualRank, // positive = overachieving
        drop: actualRank - expRank, // positive = underachieving
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const bestOver = [...clubSwings].sort(
    (a, b) => b.jump - a.jump || a.actualRank - b.actualRank,
  )[0];
  const biggestOverachiever: MidSeasonClubSwingStory | null = bestOver
    ? {
        clubId: bestOver.club.id,
        clubName:
          bestOver.club.id === USER_CLUB_ID ? state.userClub.name : bestOver.club.name,
        shortName:
          bestOver.club.id === USER_CLUB_ID
            ? state.userClub.shortName
            : bestOver.club.shortName,
        primaryColor: bestOver.club.primaryColor || '#10b981',
        isUser: bestOver.club.id === USER_CLUB_ID,
        expectedRank: bestOver.expectedRank,
        actualRank: bestOver.actualRank,
        rankDelta: bestOver.jump,
        won: bestOver.row.won,
        drawn: bestOver.row.drawn,
        lost: bestOver.row.lost,
        points: bestOver.row.points,
        summary:
          bestOver.jump > 0
            ? `개막 예상 ${bestOver.expectedRank}위 → 현재 ${bestOver.actualRank}위 (▲+${bestOver.jump}계단 폭등) · ${bestOver.row.won}승 ${bestOver.row.drawn}무 ${bestOver.row.lost}패`
            : `예상 강호의 위용! 현재 ${bestOver.actualRank}위 · ${bestOver.row.won}승 ${bestOver.row.drawn}무 ${bestOver.row.lost}패`,
      }
    : null;

  const bigClubCutoff = Math.max(6, Math.ceil(leagueSize * 0.4));
  const bigClubCandidates = clubSwings.filter(
    (c) => c.expectedRank <= bigClubCutoff && c.club.id !== bestOver?.club.id,
  );
  const underPool = bigClubCandidates.length > 0 ? bigClubCandidates : clubSwings;
  const worstUnder = [...underPool].sort(
    (a, b) => b.drop - a.drop || b.actualRank - a.actualRank,
  )[0];
  const biggestUnderachiever: MidSeasonClubSwingStory | null = worstUnder
    ? {
        clubId: worstUnder.club.id,
        clubName:
          worstUnder.club.id === USER_CLUB_ID ? state.userClub.name : worstUnder.club.name,
        shortName:
          worstUnder.club.id === USER_CLUB_ID
            ? state.userClub.shortName
            : worstUnder.club.shortName,
        primaryColor: worstUnder.club.primaryColor || '#fb7185',
        isUser: worstUnder.club.id === USER_CLUB_ID,
        expectedRank: worstUnder.expectedRank,
        actualRank: worstUnder.actualRank,
        rankDelta: worstUnder.drop,
        won: worstUnder.row.won,
        drawn: worstUnder.row.drawn,
        lost: worstUnder.row.lost,
        points: worstUnder.row.points,
        summary:
          worstUnder.drop > 0
            ? `예상 상위권(${worstUnder.expectedRank}위) 대비 ${worstUnder.actualRank}위 추락 (▼-${worstUnder.drop}계단) · ${worstUnder.row.won}승 ${worstUnder.row.drawn}무 ${worstUnder.row.lost}패`
            : `기대치 대비 아쉬운 전반기 (${worstUnder.actualRank}위 · 승점 ${worstUnder.row.points})`,
      }
    : null;

  const signatureMatch = selectSignatureMatch(
    season.userMatchHistory ?? [],
    clubsById,
  );

  // Winter Strategy Diagnostics & FA Drama Teaser
  const { positionDiagnostics, priorityPosition } = computePositionDiagnostics(
    state.starters,
    state.bench,
  );
  const allDramaHints = season.faDramaShockHints ?? [];
  const activeDramaHints = allDramaHints.filter(
    (h) => h.status === 'rumored' || h.status === 'released',
  );
  const hasUpcomingSecondHalfDrama = allDramaHints.some(
    (h) => h.half === 'second' && h.status === 'scheduled',
  );

  return {
    grade,
    userRank,
    leagueSize,
    played,
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    goalDiff,
    points,
    ppg,
    goalsPerMatch,
    concededPerMatch,
    expectedRank,
    boardTargetLabel,
    boardStatus,
    boardStatusText,
    managerComment,
    homeRecord,
    awayRecord,
    recentForm,
    longestUnbeaten,
    longestWinStreak,
    cleanSheets,
    teamAwards: {
      mvp: teamMvp,
      topScorer: teamTopScorer,
      topAssister: teamTopAssister,
      spotlightYouth,
    },
    oddsShift: computeOddsShift(titleOddsHistory),
    leagueLandscape: {
      titleTop3,
      gap1To2,
      titleSummary,
      uclCutlineRank4: rank4Row
        ? {
            row: rank4Row,
            clubName:
              rank4Row.teamId === USER_CLUB_ID
                ? state.userClub.name
                : (clubsById.get(rank4Row.teamId)?.name ?? rank4Row.teamId),
          }
        : null,
      uclCutlineRank5: rank5Row
        ? {
            row: rank5Row,
            clubName:
              rank5Row.teamId === USER_CLUB_ID
                ? state.userClub.name
                : (clubsById.get(rank5Row.teamId)?.name ?? rank5Row.teamId),
          }
        : null,
      uclCutlineGap,
      userGapToTop4,
      relegationStartRank,
      relegationSafeRow: safeRow
        ? {
            rank: relegationStartRank - 1,
            row: safeRow,
            clubName:
              safeRow.teamId === USER_CLUB_ID
                ? state.userClub.name
                : (clubsById.get(safeRow.teamId)?.name ?? safeRow.teamId),
          }
        : null,
      relegationTopRow: relTopRow
        ? {
            rank: relegationStartRank,
            row: relTopRow,
            clubName:
              relTopRow.teamId === USER_CLUB_ID
                ? state.userClub.name
                : (clubsById.get(relTopRow.teamId)?.name ?? relTopRow.teamId),
          }
        : null,
      relegationGap,
      relegationZoneRows,
    },
    leagueLeaders: {
      topScorers,
      topAssisters,
      topRatings,
    },
    hotStories: {
      biggestOverachiever,
      biggestUnderachiever,
      signatureMatch,
    },
    winterStrategy: {
      positionDiagnostics,
      priorityPosition,
      activeDramaHints,
      hasUpcomingSecondHalfDrama,
    },
  };
}
