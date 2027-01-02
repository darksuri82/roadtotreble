import { formatFormationText } from '../data/formations';
import { getSeasonTitleWinners } from './awardsEngine';
import { getLeagueById } from './dataLoader';
import { didUserWinCup } from './cupEngine';
import { USER_CLUB_ID } from './matchEngine';
import { getUserRank } from './standingsEngine';
import { didUserWinUcl } from './uclEngine';
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
} from '../components/common/PixelTrophySvg';
import type {
  DynastyChronicleStory,
  DynastyHallOfFameEntry,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  DynastySquadDiffEntry,
  DynastySquadDiffReport,
  GlobalDynastyRankingEntry,
  TrophyCabinetItem,
} from '../types/dynasty';
import type { GameState } from '../types/game';
import type {
  GlobalSquadSnapshotPlayer,
  TeamStoryHighlight,
} from '../types/legacy';
import type { Position } from '../types/player';
import { tidyScorerSummary } from '../utils/goalAssistText';
import { josa } from '../utils/josa';
import { formatManagerTitle, veteranManagerTitle } from '../utils/managerTitle';

function isUserAwardWinner(
  winner: { isUserTeam?: boolean; teamId?: string } | null | undefined,
): boolean {
  if (!winner) return false;
  return Boolean(winner.isUserTeam || winner.teamId === USER_CLUB_ID);
}

/**
 * Collects all club & individual trophies earned in the active SeasonState so far.
 * Works both mid-season (e.g. immediately after Domestic Cup victory) and post-season.
 */
export function collectSeasonTrophyItems(state: GameState): TrophyCabinetItem[] {
  const season = state.season;
  if (!season) return [];
  const seasonNumber = (season.seasonNumber ??
    state.dynasty?.currentSeasonNumber ??
    1) as DynastySeasonNumber;
  const league = getLeagueById(season.leagueId);
  const clubName = state.userClub.name;
  const items: TrophyCabinetItem[] = [];

  const rank = getUserRank(season.standings, USER_CLUB_ID);
  const row = season.standings.find((r) => r.teamId === USER_CLUB_ID);
  const leagueFinished = season.currentRound >= season.totalRounds;

  // 1) League Champion Trophy
  if (leagueFinished && rank === 1) {
    const unbeaten = (row?.lost ?? 1) === 0;
    const pts = row?.points ?? 0;
    const rec = `${row?.won ?? 0}승 ${row?.drawn ?? 0}무 ${row?.lost ?? 0}패`;
    items.push({
      id: `s${seasonNumber}-league-${season.leagueId}`,
      seasonNumber,
      category: 'club',
      variant: getLeagueTrophyVariant(season.leagueId),
      title: `${league.koreanName} 우승`,
      recipientName: clubName,
      recordSummary: unbeaten ? `무패 우승 · 승점 ${pts} (${rec})` : `승점 ${pts} (${rec})`,
      competitionLabel: league.koreanName,
    });
  }

  // 2) Domestic Cup Trophy (can be earned mid-season!)
  if (season.cup?.completed && didUserWinCup(season.cup, USER_CLUB_ID)) {
    const cupName = season.cup.meta.koreanName;
    items.push({
      id: `s${seasonNumber}-cup-${season.leagueId}`,
      seasonNumber,
      category: 'club',
      variant: getDomesticCupTrophyVariant(season.leagueId),
      title: `${cupName} 우승`,
      recipientName: clubName,
      recordSummary: `${cupName} 결승 승리`,
      competitionLabel: cupName,
    });
  }

  // 3) UEFA Champions League Trophy
  if (season.ucl?.completed && didUserWinUcl(season.ucl, USER_CLUB_ID)) {
    items.push({
      id: `s${seasonNumber}-ucl`,
      seasonNumber,
      category: 'club',
      variant: 'ucl',
      title: 'UEFA 챔피언스리그 우승',
      recipientName: clubName,
      recordSummary: '챔피언스리그 결승 승리',
      competitionLabel: 'UCL',
    });
  }

  // 4) Ballon d'Or (only after UCL completion)
  const ballon = season.ucl?.completed
    ? (season.globalAwards?.ballonDorWinner?.stats ?? null)
    : null;
  if (ballon && isUserAwardWinner(ballon)) {
    items.push({
      id: `s${seasonNumber}-ballon-${ballon.playerId}`,
      seasonNumber,
      category: 'individual',
      variant: 'ballon_dor',
      title: '발롱도르 수상',
      recipientName: ballon.playerName,
      recordSummary: `${ballon.goals}골 ${ballon.assists}도움 · 평점 ${ballon.avgRating.toFixed(2)}`,
      competitionLabel: '발롱도르',
    });
  }

  // 5) League Individual Awards (MVP, Best Defender, Top Scorer, Top Assister, Best GK)
  const awards = season.awards;
  if (awards) {
    const poty = awards.poty;
    if (poty && isUserAwardWinner(poty)) {
      items.push({
        id: `s${seasonNumber}-mvp-${poty.playerId}`,
        seasonNumber,
        category: 'individual',
        variant: 'league_mvp',
        title: `${league.koreanName} 올해의 선수 (MVP)`,
        recipientName: poty.playerName,
        recordSummary: `${poty.goals}골 ${poty.assists}도움 · 평점 ${poty.avgRating.toFixed(2)}`,
        competitionLabel: '리그 MVP',
      });
    }
    const bestDef = awards.bestDefender ?? null;
    if (bestDef && isUserAwardWinner(bestDef)) {
      items.push({
        id: `s${seasonNumber}-def-${bestDef.playerId}`,
        seasonNumber,
        category: 'individual',
        variant: 'best_defender',
        title: '최우수 수비수상',
        recipientName: bestDef.playerName,
        recordSummary: `무실점 ${bestDef.cleanSheets}회 · 평점 ${bestDef.avgRating.toFixed(2)}`,
        competitionLabel: '최우수 수비수',
      });
    }
    // v12.59.0 count titles are shared by everyone level on the count (공동 수상)
    const boot = getSeasonTitleWinners(awards, 'golden_boot');
    for (const w of boot.winners) {
      if (!isUserAwardWinner(w)) continue;
      items.push({
        id: `s${seasonNumber}-boot-${w.playerId}`,
        seasonNumber,
        category: 'individual',
        variant: 'golden_boot',
        title: boot.shared ? '공동 득점왕 (골든 부트)' : '득점왕 (골든 부트)',
        recipientName: w.playerName,
        recordSummary: `${w.goals}골 ${w.assists}도움${boot.shared ? ` · ${boot.winners.length}명 공동` : ''}`,
        competitionLabel: '득점왕',
      });
    }
    const playmaker = getSeasonTitleWinners(awards, 'playmaker');
    for (const w of playmaker.winners) {
      if (!isUserAwardWinner(w)) continue;
      items.push({
        id: `s${seasonNumber}-playmaker-${w.playerId}`,
        seasonNumber,
        category: 'individual',
        variant: 'playmaker',
        title: playmaker.shared ? '공동 도움왕 (플레이메이커)' : '도움왕 (플레이메이커)',
        recipientName: w.playerName,
        recordSummary: `${w.assists}도움 ${w.goals}골${playmaker.shared ? ` · ${playmaker.winners.length}명 공동` : ''}`,
        competitionLabel: '도움왕',
      });
    }
    const glove = getSeasonTitleWinners(awards, 'golden_glove');
    for (const w of glove.winners) {
      if (!isUserAwardWinner(w)) continue;
      items.push({
        id: `s${seasonNumber}-glove-${w.playerId}`,
        seasonNumber,
        category: 'individual',
        variant: 'golden_glove',
        title: glove.shared ? '공동 골든 글러브 (최고 GK)' : '골든 글러브 (최고 GK)',
        recipientName: w.playerName,
        recordSummary: `무실점 ${w.cleanSheets}회 · 평점 ${w.avgRating.toFixed(2)}${glove.shared ? ` · ${glove.winners.length}명 공동` : ''}`,
        competitionLabel: '골든 글러브',
      });
    }
  }

  return items;
}

/**
 * Synthesizes trophy cabinet items from a DynastySeasonSnapshot (supports both rich v11.1+ snapshots
 * with individual awards and legacy v11.0.0 snapshots safely).
 */
export function buildTrophyItemsFromSeasonSnapshot(
  snap: DynastySeasonSnapshot,
  clubName: string,
): TrophyCabinetItem[] {
  if (snap.trophyItems && snap.trophyItems.length > 0) {
    return snap.trophyItems;
  }
  const items: TrophyCabinetItem[] = [];
  if (snap.isLeagueChampion) {
    items.push({
      id: `s${snap.seasonNumber}-league-${snap.leagueId}`,
      seasonNumber: snap.seasonNumber,
      category: 'club',
      variant: getLeagueTrophyVariant(snap.leagueId),
      title: `${snap.leagueKoreanName} 우승`,
      recipientName: clubName,
      recordSummary: `승점 ${snap.leaguePoints} (${snap.leagueRecord})`,
      competitionLabel: snap.leagueKoreanName,
    });
  }
  if (snap.cupWon) {
    items.push({
      id: `s${snap.seasonNumber}-cup-${snap.leagueId}`,
      seasonNumber: snap.seasonNumber,
      category: 'club',
      variant: getDomesticCupTrophyVariant(snap.leagueId),
      title: `${snap.cupName} 우승`,
      recipientName: clubName,
      recordSummary: `${snap.cupName} 결승 승리`,
      competitionLabel: snap.cupName,
    });
  }
  if (snap.uclWon) {
    items.push({
      id: `s${snap.seasonNumber}-ucl`,
      seasonNumber: snap.seasonNumber,
      category: 'club',
      variant: 'ucl',
      title: 'UEFA 챔피언스리그 우승',
      recipientName: clubName,
      recordSummary: '챔피언스리그 결승 승리',
      competitionLabel: 'UCL',
    });
  }
  return items;
}

/**
 * Builds the live cumulative trophy cabinet across completed past Dynasty seasons + current active season.
 */
export function buildLiveTrophyCabinet(state: GameState): TrophyCabinetItem[] {
  const clubName = state.userClub.name;
  const byId = new Map<string, TrophyCabinetItem>();
  const currentSeasonNum =
    state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1;

  for (const snap of state.dynasty?.seasonSnapshots ?? []) {
    if (snap.seasonNumber === currentSeasonNum && state.phase !== 'offseason') {
      continue;
    }
    for (const item of buildTrophyItemsFromSeasonSnapshot(snap, clubName)) {
      byId.set(item.id, item);
    }
  }

  if (state.phase !== 'offseason') {
    for (const item of collectSeasonTrophyItems(state)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => a.seasonNumber - b.seasonNumber,
  );
}

/**
 * Reconstructs the complete 3-season trophy cabinet for any Dynasty Archive or Global Ranking entry.
 */
export function buildTrophyCabinetFromDynastyEntry(
  entry: Pick<
    DynastyHallOfFameEntry,
    'trophyCabinet' | 'seasonSnapshots' | 'userClub'
  > |
    Pick<
      GlobalDynastyRankingEntry,
      'trophyCabinet' | 'seasonSummaries' | 'clubName' | 'finalSquadSnapshot'
    >,
): TrophyCabinetItem[] {
  if ('trophyCabinet' in entry && entry.trophyCabinet && entry.trophyCabinet.length > 0) {
    return entry.trophyCabinet;
  }
  if (
    'finalSquadSnapshot' in entry &&
    entry.finalSquadSnapshot?.trophyCabinet &&
    entry.finalSquadSnapshot.trophyCabinet.length > 0
  ) {
    return entry.finalSquadSnapshot.trophyCabinet;
  }
  const clubName =
    'userClub' in entry ? entry.userClub.name : entry.clubName;
  const snaps =
    'seasonSnapshots' in entry ? entry.seasonSnapshots : entry.seasonSummaries;

  const byId = new Map<string, TrophyCabinetItem>();
  for (const snap of snaps ?? []) {
    for (const item of buildTrophyItemsFromSeasonSnapshot(snap, clubName)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => a.seasonNumber - b.seasonNumber,
  );
}

/**
 * Computes structured squad diff between two adjacent Dynasty season snapshots (S1->S2 or S2->S3).
 */
export function computeDynastySeasonSquadDiff(
  prevSnap: DynastySeasonSnapshot | undefined,
  nextSnap: DynastySeasonSnapshot | undefined,
): DynastySquadDiffReport | null {
  if (!prevSnap || !nextSnap) return null;
  const prevAll: GlobalSquadSnapshotPlayer[] = [
    ...(prevSnap.startersSnapshot ?? []),
    ...(prevSnap.benchSnapshot ?? []),
  ];
  const nextAll: GlobalSquadSnapshotPlayer[] = [
    ...(nextSnap.startersSnapshot ?? []),
    ...(nextSnap.benchSnapshot ?? []),
  ];
  if (prevAll.length === 0 || nextAll.length === 0) return null;

  const prevById = new Map(prevAll.map((p) => [p.id, p]));
  const nextById = new Map(nextAll.map((p) => [p.id, p]));
  const retiredSet = new Set(prevSnap.retiredAfterSeasonIds ?? []);

  const retired: DynastySquadDiffEntry[] = [];
  const departed: DynastySquadDiffEntry[] = [];
  const joined: DynastySquadDiffEntry[] = [];
  const youthPromoted: DynastySquadDiffEntry[] = [];
  const improved: DynastySquadDiffEntry[] = [];
  const declined: DynastySquadDiffEntry[] = [];

  for (const prev of prevAll) {
    const cur = nextById.get(prev.id);
    if (!cur) {
      const entry: DynastySquadDiffEntry = {
        playerId: prev.id,
        playerName: prev.name,
        position: (prev.position as Position) || 'MF',
        oldOvr: prev.ovr,
        age: prev.age,
      };
      if (retiredSet.has(prev.id) || (typeof prev.age === 'number' && prev.age >= 35)) {
        retired.push(entry);
      } else {
        departed.push(entry);
      }
      continue;
    }

    const delta = cur.ovr - prev.ovr;
    const newlyAwakened = Boolean(
      cur.awakening &&
        (!prev.awakening || cur.awakening.awakenedSeasonNumber === nextSnap.seasonNumber),
    );
    if (delta > 0) {
      improved.push({
        playerId: cur.id,
        playerName: cur.name,
        position: (cur.position as Position) || 'MF',
        oldOvr: prev.ovr,
        newOvr: cur.ovr,
        ovrDelta: delta,
        age: cur.age,
        awakened: newlyAwakened,
      });
    } else if (delta < 0) {
      declined.push({
        playerId: cur.id,
        playerName: cur.name,
        position: (cur.position as Position) || 'MF',
        oldOvr: prev.ovr,
        newOvr: cur.ovr,
        ovrDelta: delta,
        age: cur.age,
      });
    }
  }

  for (const cur of nextAll) {
    if (prevById.has(cur.id)) continue;
    const entry: DynastySquadDiffEntry = {
      playerId: cur.id,
      playerName: cur.name,
      position: (cur.position as Position) || 'MF',
      newOvr: cur.ovr,
      age: cur.age,
      isYouthAcademy: cur.isYouthAcademy,
    };
    if (cur.isYouthAcademy || cur.id.startsWith('youth-')) {
      youthPromoted.push(entry);
    } else {
      joined.push(entry);
    }
  }

  improved.sort((a, b) => (b.ovrDelta ?? 0) - (a.ovrDelta ?? 0));
  declined.sort((a, b) => (a.ovrDelta ?? 0) - (b.ovrDelta ?? 0));
  joined.sort((a, b) => (b.newOvr ?? 0) - (a.newOvr ?? 0));

  return {
    fromSeason: prevSnap.seasonNumber as 1 | 2,
    toSeason: nextSnap.seasonNumber as 2 | 3,
    retired,
    joined,
    youthPromoted,
    departed,
    improved,
    declined,
  };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickBySeed<T>(arr: readonly T[], seed: string): T {
  return arr[hashSeed(seed) % arr.length];
}

/**
 * Generates an editorial 1~3 sentence Dynasty intro and 3-year chronological Dynasty story
 * connecting Season 1 -> Offseason -> Season 2 -> Offseason -> Season 3 Finale.
 * Works both for freshly finished dynasties and legacy v11.0.0 entries cleanly.
 */
export function generateDynastyChronicleStory(params: {
  clubName: string;
  managerName: string;
  leagueKoreanName: string;
  snapshots: readonly DynastySeasonSnapshot[];
  totalTrophies: number;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  trebleCount: number;
  hasLeagueThreepeat: boolean;
  hasUclThreepeat: boolean;
  awakenedCount: number;
  youthAwakenedCount: number;
  franchiseStarName?: string;
  franchiseStarSummary?: string;
  seedKey?: string;
}): DynastyChronicleStory {
  const {
    clubName,
    managerName,
    leagueKoreanName,
    snapshots,
    totalTrophies,
    leagueTitles,
    cupTitles,
    uclTitles,
    trebleCount,
    hasLeagueThreepeat,
    hasUclThreepeat,
    awakenedCount,
    youthAwakenedCount,
    franchiseStarName,
    franchiseStarSummary,
    seedKey = `${clubName}-${managerName}-${totalTrophies}`,
  } = params;

  const s1 = snapshots[0];
  const s2 = snapshots[1];
  const s3 = snapshots[2];
  const diff12 = computeDynastySeasonSquadDiff(s1, s2);
  const diff23 = computeDynastySeasonSquadDiff(s2, s3);

  // ── 1) Editorial 2~3 Sentence Dynasty Intro ──
  const introSentences: string[] = [];
  if (trebleCount >= 2 || (hasLeagueThreepeat && hasUclThreepeat)) {
    introSentences.push(
      pickBySeed(
        [
          `${josa(veteranManagerTitle(managerName), '이/가')} 이끈 3년, ${josa(clubName, '은/는')} 트로피 ${totalTrophies}개를 들었다. 구단은 진열장을 새로 짜야 했다.`,
          `리그도 챔피언스리그도 ${clubName}의 차지였다. ${veteranManagerTitle(managerName)}의 3년은 그렇게 남았다.`,
        ],
        `${seedKey}-i1`,
      ),
    );
  } else if (hasUclThreepeat) {
    introSentences.push(
      `${veteranManagerTitle(managerName)}의 ${josa(clubName, '은/는')} 세 시즌 연속 빅이어를 들었다. 유럽 결승에서 이 팀을 막은 상대는 없었다.`,
    );
  } else if (hasLeagueThreepeat) {
    introSentences.push(
      pickBySeed(
        [
          `${josa(clubName, '은/는')} ${leagueKoreanName}에서 3년 내리 우승했다. 쫓아오는 팀은 바뀌어도 순위표 맨 위는 그대로였다.`,
          `세 시즌 동안 ${leagueKoreanName} 우승컵은 한 번도 ${josa(clubName, '을/를')} 떠나지 않았다.`,
        ],
        `${seedKey}-i2`,
      ),
    );
  } else if (uclTitles >= 1 && leagueTitles >= 1) {
    introSentences.push(
      `${josa(clubName, '은/는')} 3년 동안 ${leagueKoreanName} ${leagueTitles}회, 챔피언스리그 ${uclTitles}회 우승을 했다. ${josa(veteranManagerTitle(managerName), '과/와')} 함께 든 트로피는 모두 ${totalTrophies}개다.`,
    );
  } else if (totalTrophies >= 3) {
    introSentences.push(
      `${josa(veteranManagerTitle(managerName), '과/와')} 함께한 3년, ${clubName} 진열장에는 트로피 ${totalTrophies}개가 늘었다.`,
    );
  } else if (totalTrophies >= 1) {
    introSentences.push(
      `매 시즌 순탄하지는 않았다. 그래도 ${josa(veteranManagerTitle(managerName), '과/와')} ${josa(clubName, '은/는')} 3년 동안 트로피 ${totalTrophies}개를 들었다.`,
    );
  } else {
    introSentences.push(
      `${veteranManagerTitle(managerName)}의 3시즌에 트로피는 없었다. 그래도 ${clubName} 팬들은 매주 자리를 채웠다.`,
    );
  }

  // Second sentence: identity angle (youth/awakening, tactical evolution, or franchise star)
  if (awakenedCount >= 3 || youthAwakenedCount >= 1) {
    introSentences.push(
      youthAwakenedCount >= 1
        ? awakenedCount > 1
          ? `아카데미 출신을 포함해 ${awakenedCount}명이 이 팀에서 각성했다.`
          : '아카데미에서 올라온 선수가 이 팀에서 각성했다.'
        : `주전이 나이 들어 가는 사이 ${awakenedCount}명이 각성해 빈자리를 메웠다.`,
    );
  } else if (s1 && s3 && s1.formation && s3.formation && s1.formation !== s3.formation) {
    introSentences.push(
      `시즌 1은 ${josa(formatFormationText(s1.formation), '으로/로')}, 시즌 3은 ${josa(formatFormationText(s3.formation), '으로/로')} 뛰었다. 선수가 바뀌면 전술도 바꿨다.`,
    );
  } else if (franchiseStarName) {
    introSentences.push(
      `3년 내내 팀의 얼굴은 바뀌지 않았다. ${franchiseStarName}${franchiseStarSummary ? `(${franchiseStarSummary})` : ''}.`,
    );
  } else {
    introSentences.push(
      `세 시즌을 지나며 선수는 바뀌었지만 ${clubName}의 축구는 이어졌다.`,
    );
  }

  // ── 2) Chronological 3-Year Dynasty Chapters ──
  const chapters: TeamStoryHighlight[] = [];

  // Chapter 1: Season 1 Founding
  if (s1) {
    chapters.push({
      kind: 'opening',
      period: '시즌 1',
      tag: s1.isTreble
        ? '첫 시즌 트레블'
        : s1.isLeagueChampion
          ? '리그 챔피언'
          : '첫 시즌',
      title: s1.isTreble
        ? `${clubName}, 첫해부터 트로피 세 개`
        : s1.isLeagueChampion
          ? `${clubName}, 첫 시즌에 ${leagueKoreanName} 우승`
          : `리그 ${s1.finalLeagueRank}위(${s1.leaguePoints}점)로 출발한 3년`,
      detail: `${formatManagerTitle(managerName)}의 첫 시즌 성적은 리그 ${s1.finalLeagueRank}위(${s1.leagueRecord}), ${s1.cupName} ${s1.cupResultLabel}, UCL ${s1.uclResultLabel}.${s1.topScorerSummary && s1.topScorerSummary !== '-' ? ` 팀에서 가장 많은 골을 넣은 선수는 ${tidyScorerSummary(s1.topScorerSummary)}.` : ''}`,
      metric: `${s1.seasonScore.totalScore.toLocaleString()}점`,
    });
  }

  // Chapter 2: S1 -> S2 Offseason Turning Point (if diff exists)
  if (diff12) {
    const bits: string[] = [];
    if (diff12.retired.length > 0) {
      bits.push(`${diff12.retired.map((r) => r.playerName).slice(0, 2).join(', ')} 은퇴`);
    }
    if (diff12.joined.length > 0) {
      bits.push(`${diff12.joined.map((j) => j.playerName).slice(0, 2).join(', ')} 영입`);
    }
    if (diff12.youthPromoted.length > 0) {
      bits.push(`유스 ${diff12.youthPromoted[0].playerName} 콜업`);
    }
    if (diff12.improved.length > 0) {
      const topUp = diff12.improved[0];
      bits.push(`${topUp.playerName} OVR ${topUp.oldOvr}→${topUp.newOvr} 성장`);
    }
    if (bits.length > 0) {
      chapters.push({
        kind: 'turning_point',
        period: 'S1→S2',
        tag: '오프시즌',
        title: '시즌 1이 끝난 여름',
        detail: `${bits.join(' · ')}. 시즌 2 준비는 그렇게 시작됐다.`,
        metric:
          s1 && s2
            ? `선발 OVR ${s1.teamAvgOvr.toFixed(1)}→${s2.teamAvgOvr.toFixed(1)}`
            : undefined,
      });
    }
  }

  // Chapter 3: Season 2 Defense / Rebound
  if (s2) {
    const defendedLeague = Boolean(s1?.isLeagueChampion && s2.isLeagueChampion);
    const rebounded = Boolean(s1 && s2.finalLeagueRank < s1.finalLeagueRank);
    chapters.push({
      kind: s2.isLeagueChampion || s2.uclWon ? 'title_match' : rebounded ? 'comeback' : 'setback',
      period: '시즌 2',
      tag: defendedLeague
        ? '리그 2년 연속 우승'
        : s2.uclWon
          ? '유럽 챔피언'
          : rebounded
            ? '순위 상승'
            : '두 번째 시즌',
      title: defendedLeague
        ? '디펜딩 챔피언, 우승컵을 지켜내다'
        : s2.isTreble
          ? '시즌 2에 이룬 트레블'
          : s2.uclWon
            ? `두 번째 해, ${josa(clubName, '이/가')} 빅이어를 들었다`
            : rebounded
              ? `리그 ${s1?.finalLeagueRank}위에서 ${s2.finalLeagueRank}위로 올라선 시즌 2`
              : `리그 ${s2.finalLeagueRank}위(${s2.leaguePoints}점)로 마친 시즌 2`,
      detail: `리그 ${s2.finalLeagueRank}위(${s2.leagueRecord}), ${s2.cupName} ${s2.cupResultLabel}, UCL ${josa(s2.uclResultLabel, '으로/로')} 2년 차를 마쳤다.${s2.awakenedCountThisSeason > 0 ? ` 시즌 도중 ${s2.awakenedCountThisSeason}명이 각성했다.` : ''}`,
      metric: `${s2.seasonScore.totalScore.toLocaleString()}점`,
    });
  }

  // Chapter 4: S2 -> S3 Offseason (Last Dance prep)
  if (diff23 && (diff23.joined.length > 0 || diff23.retired.length > 0 || diff23.improved.length > 0)) {
    const bits: string[] = [];
    if (diff23.retired.length > 0) {
      bits.push(`${diff23.retired[0].playerName} 현역 은퇴`);
    }
    if (diff23.joined.length > 0) {
      bits.push(`${diff23.joined.map((j) => j.playerName).slice(0, 2).join(', ')} 합류`);
    }
    if (diff23.youthPromoted.length > 0) {
      bits.push(`유스 ${diff23.youthPromoted[0].playerName} 승격`);
    }
    if (diff23.declined.length > 0) {
      bits.push(`노장 ${diff23.declined.length}명 기량 하락`);
    }
    if (bits.length > 0) {
      chapters.push({
        kind: 'turning_point',
        period: 'S2→S3',
        tag: '오프시즌',
        title: '마지막 시즌을 앞둔 여름',
        detail: `${bits.join(' · ')}. 시즌 3에 뛸 선수단이 정해졌다.`,
        metric:
          s2 && s3
            ? `선발 OVR ${s2.teamAvgOvr.toFixed(1)}→${s3.teamAvgOvr.toFixed(1)}`
            : undefined,
      });
    }
  }

  // Chapter 5: Season 3 Finale & Epilogue
  if (s3) {
    const legacyBits = [
      totalTrophies > 0 ? `트로피 ${totalTrophies}개` : '',
      awakenedCount > 0 ? `각성 선수 ${awakenedCount}명` : '',
    ].filter(Boolean);
    chapters.push({
      kind: 'epilogue',
      period: '시즌 3',
      tag: hasLeagueThreepeat || hasUclThreepeat
        ? '3년 연속 우승'
        : s3.isTreble
          ? '마지막 시즌 트레블'
          : totalTrophies > 0
            ? '3시즌 결산'
            : '세 시즌의 끝',
      title: hasLeagueThreepeat && hasUclThreepeat
        ? '리그도 유럽도 3년 연속 우승'
        : hasLeagueThreepeat
          ? `${leagueKoreanName} 3년 연속 우승으로 끝낸 마지막 시즌`
          : hasUclThreepeat
            ? `${clubName}, 세 번째 시즌에도 빅이어`
            : s3.uclWon || s3.isLeagueChampion
              ? `트로피와 함께 끝난 ${clubName}의 3년`
              : totalTrophies > 0
                ? `3시즌 트로피 ${totalTrophies}개 (리그 ${leagueTitles} · 컵 ${cupTitles} · UCL ${uclTitles})`
                : '트로피 없이 끝난 3시즌',
      detail: `마지막 시즌은 리그 ${s3.finalLeagueRank}위(${s3.leagueRecord}), ${s3.cupName} ${s3.cupResultLabel}, UCL ${s3.uclResultLabel}. ${
        legacyBits.length > 0
          ? `${veteranManagerTitle(managerName)}의 ${josa(clubName, '은/는')} 3시즌 동안 ${josa(legacyBits.join(', '), '을/를')} 남겼다.`
          : `${veteranManagerTitle(managerName)}의 3시즌은 여기서 끝났다.`
      }`,
      metric: totalTrophies > 0 ? `트로피 ${totalTrophies}개` : undefined,
    });
  }

  return {
    intro: introSentences.join(' '),
    chapters,
  };
}
