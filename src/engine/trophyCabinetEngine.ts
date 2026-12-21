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
import { josa, josaOf } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';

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
      recordSummary: `${cupName} 결승 제패`,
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
      recordSummary: '유럽 최정상 빅이어 제패',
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
      recordSummary: `${snap.cupName} 결승 우승`,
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
      recordSummary: '유럽 최정상 빅이어 제패',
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
          `${josa(formatManagerTitle(managerName), '이/가')} 빚어낸 ${clubName}의 3년은 유럽 축구사에 두 번 다시 나오기 힘든 절대 왕조였다.`,
          `리그와 챔피언스리그의 벽을 송두리째 허문 ${josa(clubName, '은/는')} ${managerName} 체제 아래 전무후무한 황금 제국을 세웠다.`,
        ],
        `${seedKey}-i1`,
      ),
    );
  } else if (hasUclThreepeat) {
    introSentences.push(
      `${formatManagerTitle(managerName)}의 ${josa(clubName, '은/는')} 3시즌 연속 빅이어를 들어 올리며 '유럽 최강의 토너먼트 제왕'이라는 칭호를 영구히 각인했다.`,
    );
  } else if (hasLeagueThreepeat) {
    introSentences.push(
      pickBySeed(
        [
          `${leagueKoreanName} 3연패 쓰리핏을 완성한 ${josa(clubName, '은/는')} ${formatManagerTitle(managerName)}의 치밀한 장기 운영으로 리그의 패권을 완전히 장악했다.`,
          `세 시즌 내내 단 한 번도 정상 자리를 내주지 않은 ${clubName}의 ${leagueKoreanName} 3연패는 완벽한 왕조의 증명이었다.`,
        ],
        `${seedKey}-i2`,
      ),
    );
  } else if (uclTitles >= 1 && leagueTitles >= 1) {
    introSentences.push(
      `${josa(formatManagerTitle(managerName), '이/가')} 이끈 ${josa(clubName, '은/는')} 3년 동안 ${leagueKoreanName}(${leagueTitles}회)${josaOf(leagueKoreanName, '와/과')} 챔피언스리그(${uclTitles}회) 정상을 모두 밟으며 총 ${totalTrophies}관왕의 찬란한 시대를 열었다.`,
    );
  } else if (totalTrophies >= 3) {
    introSentences.push(
      `${josa(clubName, '은/는')} ${josa(formatManagerTitle(managerName), '과/와')} 함께 3시즌간 총 ${totalTrophies}개의 트로피를 수집하며 ${leagueKoreanName}의 판도를 바꾼 강호로 우뚝 섰다.`,
    );
  } else if (totalTrophies >= 1) {
    introSentences.push(
      `우여곡절 속에서도 ${totalTrophies}개의 우승 트로피를 품에 안은 ${clubName}의 3년은 ${formatManagerTitle(managerName)}의 뚝심과 반등이 빛난 여정이었다.`,
    );
  } else {
    introSentences.push(
      `우승 문턱에서 번번이 시련을 맞았지만, ${josa(formatManagerTitle(managerName), '과/와')} ${josa(clubName, '이/가')} 3시즌간 써 내려간 도전과 세대교체의 서사는 팬들에게 깊은 울림을 남겼다.`,
    );
  }

  // Second sentence: identity angle (youth/awakening, tactical evolution, or franchise star)
  if (awakenedCount >= 3 || youthAwakenedCount >= 1) {
    introSentences.push(
      youthAwakenedCount >= 1
        ? `특히 구단 아카데미 출신을 포함해 무려 ${awakenedCount}명의 포텐 각성 선수를 배출하며 '명문 육성 왕조'의 교과서를 썼다.`
        : `3시즌 동안 ${awakenedCount}명의 선수가 포텐 각성을 터뜨리며 노화와 세대교체의 파고를 압도적인 육성력으로 돌파했다.`,
    );
  } else if (s1 && s3 && s1.formation && s3.formation && s1.formation !== s3.formation) {
    introSentences.push(
      `시즌 1의 ${s1.formation}에서 출발해 시즌 3 ${josa(s3.formation, '으로/로')} 진화한 전술적 유연성이 장기 레이스를 지탱한 핵심 동력이었다.`,
    );
  } else if (franchiseStarName) {
    introSentences.push(
      `3시즌을 관통한 프랜차이즈 스타 ${franchiseStarName}${franchiseStarSummary ? `(${franchiseStarSummary})` : ''}${josaOf(franchiseStarName, '을/를')} 중심으로 단단한 팀 컬러를 구축했다.`,
    );
  } else {
    introSentences.push(
      `세 번의 이적시장과 에이징 커브 속에서도 흔들리지 않는 스쿼드 관리로 ${clubName}만의 정체성을 완성했다.`,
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
        ? '창단 트레블'
        : s1.isLeagueChampion
          ? '초대 챔피언'
          : '왕조의 서막',
      title: s1.isTreble
        ? `시즌 1부터 트레블! ${clubName} 제국의 충격적인 탄생`
        : s1.isLeagueChampion
          ? `${leagueKoreanName} 첫 제패로 열어젖힌 왕조의 문`
          : `리그 ${s1.finalLeagueRank}위(${s1.leaguePoints}점)로 시작된 3년 대장정`,
      detail: `${formatManagerTitle(managerName)}의 첫 시즌, ${josa(clubName, '은/는')} 리그 ${s1.finalLeagueRank}위(${s1.leagueRecord}) · ${s1.cupName} ${s1.cupResultLabel} · UCL ${s1.uclResultLabel}의 성적을 남겼다.${s1.topScorerSummary && s1.topScorerSummary !== '-' ? ` 첫해 공격을 이끈 주역은 ${s1.topScorerSummary}였다.` : ''}`,
      metric: `${s1.seasonScore.totalScore.toLocaleString()} PTS`,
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
        tag: '첫 번째 세대교체',
        title: '여름 오프시즌, 왕조 유지를 위한 스쿼드 재편',
        detail: `첫 시즌 종료 후 ${bits.join(' · ')} 등 과감한 리빌딩을 단행하며 시즌 2에 대비했다.`,
        metric:
          s1 && s2
            ? `OVR ${s1.teamAvgOvr.toFixed(1)}→${s2.teamAvgOvr.toFixed(1)}`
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
        ? '리그 2연패'
        : s2.uclWon
          ? '유럽 제패'
          : rebounded
            ? '반등 성공'
            : '시련과 도약',
      title: defendedLeague
        ? '디펜딩 챔피언의 품격, 2년 연속 왕좌 수성'
        : s2.isTreble
          ? '완벽한 전성기, 시즌 2 트레블 대업'
          : s2.uclWon
            ? `유럽 정상 정복! ${clubName}의 두 번째 해`
            : rebounded
              ? `리그 ${s1?.finalLeagueRank}위에서 ${s2.finalLeagueRank}위로 도약한 시즌 2`
              : `거센 견제 속 리그 ${s2.finalLeagueRank}위(${s2.leaguePoints}점) 마무리`,
      detail: `리그 ${s2.finalLeagueRank}위(${s2.leagueRecord}), ${s2.cupName} ${s2.cupResultLabel}, UCL ${josa(s2.uclResultLabel, '으로/로')} 2년 차를 마쳤다.${s2.awakenedCountThisSeason > 0 ? ` 시즌 중 ${s2.awakenedCountThisSeason}명이 포텐 각성을 터뜨리며 전력의 축이 넓어졌다.` : ''}`,
      metric: `${s2.seasonScore.totalScore.toLocaleString()} PTS`,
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
      bits.push(`성골 유스 ${diff23.youthPromoted[0].playerName} 승격`);
    }
    if (diff23.declined.length > 0) {
      bits.push(`베테랑 노화(${diff23.declined.length}명) 관리`);
    }
    if (bits.length > 0) {
      chapters.push({
        kind: 'turning_point',
        period: 'S2→S3',
        tag: '라스트 댄스 준비',
        title: '최종 시즌을 향한 마지막 퍼즐',
        detail: `시즌 3 개막을 앞두고 ${bits.join(' · ')} 과정을 거치며 왕조 피날레를 위한 최종 라인업을 완성했다.`,
        metric:
          s2 && s3
            ? `OVR ${s2.teamAvgOvr.toFixed(1)}→${s3.teamAvgOvr.toFixed(1)}`
            : undefined,
      });
    }
  }

  // Chapter 5: Season 3 Finale & Epilogue
  if (s3) {
    chapters.push({
      kind: 'epilogue',
      period: '시즌 3 · 피날레',
      tag: hasLeagueThreepeat || hasUclThreepeat
        ? '쓰리핏 전설'
        : s3.isTreble
          ? '트레블 피날레'
          : '왕조 완결',
      title: hasLeagueThreepeat && hasUclThreepeat
        ? '리그·UCL 동시 쓰리핏! 축구 역사를 새로 쓰다'
        : hasLeagueThreepeat
          ? `${leagueKoreanName} 3연패 쓰리핏으로 완성된 라스트 댄스`
          : hasUclThreepeat
            ? '3년 연속 빅이어, 영원히 기억될 유럽의 제왕'
            : s3.uclWon || s3.isLeagueChampion
              ? `우승 트로피로 화려하게 장식한 ${clubName} 3년의 피날레`
              : `총 ${totalTrophies}관왕(리그 ${leagueTitles} · 컵 ${cupTitles} · UCL ${uclTitles})으로 막을 내린 3시즌 왕조`,
      detail: `마지막 시즌에서 리그 ${s3.finalLeagueRank}위(${s3.leagueRecord}), ${s3.cupName} ${s3.cupResultLabel}, UCL ${josa(s3.uclResultLabel, '을/를')} 기록했다. ${formatManagerTitle(managerName)}의 ${josa(clubName, '은/는')} 3시즌 통산 ${totalTrophies}관왕과 포텐 각성 ${awakenedCount}명이라는 유산을 구단 역사에 아로새겼다.`,
      metric: `통산 ${totalTrophies}관왕`,
    });
  }

  return {
    intro: introSentences.join(' '),
    chapters,
  };
}
