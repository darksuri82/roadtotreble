import type { DynastyCareerState } from '../types/dynasty';
import type {
  BigMatchSpotlightInfo,
  PreMatchGambitId,
  RevengeTargetPlayerInfo,
  SeasonState,
} from '../types/game';
import type { Club, Fixture, MatchResult } from '../types/league';
import type { Player } from '../types/player';
import type { CupStageId } from '../types/cup';
import type { UclPhaseStage } from '../types/ucl';
import { USER_CLUB_ID } from './matchEngine';

export interface PreMatchGambitMeta {
  id: PreMatchGambitId;
  icon: string;
  label: string;
  shortLabel: string;
  benefitText: string;
  riskText: string;
}

export const PRE_MATCH_GAMBITS: Record<PreMatchGambitId, PreMatchGambitMeta> = {
  high_press_h1: {
    id: 'high_press_h1',
    icon: '⚡',
    label: '전반 강압박',
    shortLabel: '전반 강압박',
    benefitText: '전반 공격·압박 효율 상승 (+xG)',
    riskText: '후반 선발 전원 체력 소모 추가 (+9%)',
  },
  mark_ace: {
    id: 'mark_ace',
    icon: '🔒',
    label: '에이스 대인 마크',
    shortLabel: '에이스 마크',
    benefitText: '상대 최고 OVR 1명 경기 영향력 억제 (실효 -3)',
    riskText: '파울·경고 리스크 소폭 상승',
  },
  pragmatic_counter: {
    id: 'pragmatic_counter',
    icon: '🛡️',
    label: '실리 역습',
    shortLabel: '실리 역습',
    benefitText: '실점 억제·역습 전환 효율 상승',
    riskText: '점유율·전체 슈팅 볼륨 소폭 감소',
  },
  none: {
    id: 'none',
    icon: '📋',
    label: '기본 전술 유지',
    shortLabel: '기본 유지',
    benefitText: '추가 보정·리스크 없음',
    riskText: '기본 전술 그대로 진행',
  },
};

export const PRE_MATCH_GAMBIT_ORDER: readonly PreMatchGambitId[] = [
  'high_press_h1',
  'mark_ace',
  'pragmatic_counter',
  'none',
] as const;

export interface GambitMatchModifiers {
  userXgBonus: number;
  userOppXgPenalty: number;
  userAttDelta: number;
  userMidDelta: number;
  userDefDelta: number;
  userPossessionDelta: number;
  userShotVolumeMult: number;
  userExtraStaminaDrainPct: number;
  userYellowCardRiskBonus: number;
  markOpponentAceOvrPenalty: number;
  markOpponentAceShareMult: number;
}

const ZERO_GAMBIT_MODS: GambitMatchModifiers = {
  userXgBonus: 0,
  userOppXgPenalty: 0,
  userAttDelta: 0,
  userMidDelta: 0,
  userDefDelta: 0,
  userPossessionDelta: 0,
  userShotVolumeMult: 1,
  userExtraStaminaDrainPct: 0,
  userYellowCardRiskBonus: 0,
  markOpponentAceOvrPenalty: 0,
  markOpponentAceShareMult: 1,
};

/**
 * Pure, balanced 1-match tradeoff modifiers for the 4 pre-match gambits.
 * Every active gambit carries both a clear tactical upside and an authentic downside.
 */
export function computeGambitMatchModifiers(params: {
  gambit?: PreMatchGambitId | null;
  isSecondHalf: boolean;
  isFullMatchQuickSim: boolean;
}): GambitMatchModifiers {
  const { gambit, isSecondHalf, isFullMatchQuickSim } = params;
  if (!gambit || gambit === 'none') {
    return ZERO_GAMBIT_MODS;
  }

  if (gambit === 'high_press_h1') {
    if (isFullMatchQuickSim) {
      // Quick full-match sim blends 1st-half pressing burst with 2nd-half stamina drain tradeoff
      return {
        ...ZERO_GAMBIT_MODS,
        userXgBonus: 0.16,
        userOppXgPenalty: -0.08,
        userAttDelta: 0.9,
        userMidDelta: 0.5,
        userDefDelta: -0.5,
        userExtraStaminaDrainPct: 9,
      };
    }
    if (!isSecondHalf) {
      return {
        ...ZERO_GAMBIT_MODS,
        userXgBonus: 0.26,
        userAttDelta: 1.3,
        userMidDelta: 0.9,
        userPossessionDelta: 2,
        userExtraStaminaDrainPct: 0,
      };
    }
    // 2nd half: all 1st-half starters pay +9% extra stamina drain
    return {
      ...ZERO_GAMBIT_MODS,
      userDefDelta: -0.4,
      userExtraStaminaDrainPct: 9,
    };
  }

  if (gambit === 'mark_ace') {
    return {
      ...ZERO_GAMBIT_MODS,
      userOppXgPenalty: 0.14,
      userYellowCardRiskBonus: 0.24,
      markOpponentAceOvrPenalty: 3,
      markOpponentAceShareMult: 0.58,
    };
  }

  // pragmatic_counter
  return {
    ...ZERO_GAMBIT_MODS,
    userXgBonus: -0.05,
    userOppXgPenalty: 0.22,
    userDefDelta: 1.15,
    userMidDelta: -0.3,
    userPossessionDelta: -4.5,
    userShotVolumeMult: 0.86,
  };
}

/**
 * Picks the opponent's highest-OVR starter (preferring outfield stars over GK)
 * as the target for `mark_ace` and spotlight briefing.
 */
export function findOpponentAceStarter(
  opponentRoster: readonly Player[],
): { playerId: string; playerName: string; position: Player['position']; ovr: number } | null {
  if (opponentRoster.length === 0) return null;
  const starters = opponentRoster.slice(0, 11);
  const outfield = starters.filter((p) => p.position !== 'GK');
  const pool = outfield.length > 0 ? outfield : starters;
  const sorted = [...pool].sort((a, b) => b.ovr - a.ovr || b.att - a.att);
  const ace = sorted[0];
  if (!ace) return null;
  return {
    playerId: ace.id,
    playerName: ace.name,
    position: ace.position,
    ovr: ace.ovr,
  };
}

/**
 * Computes current consecutive wins and unbeaten run for a club from played league fixtures.
 */
export function computeClubLeagueStreaks(
  fixtures: readonly Fixture[],
  clubId: string,
): { winStreak: number; unbeatenStreak: number } {
  const played = fixtures
    .filter(
      (f) =>
        f.played &&
        f.result &&
        (f.homeTeamId === clubId || f.awayTeamId === clubId),
    )
    .sort((a, b) => a.round - b.round);

  let winStreak = 0;
  let unbeatenStreak = 0;

  for (let i = played.length - 1; i >= 0; i -= 1) {
    const f = played[i];
    const r = f.result!;
    const isHome = f.homeTeamId === clubId;
    const myG = isHome ? r.homeGoals : r.awayGoals;
    const oppG = isHome ? r.awayGoals : r.homeGoals;
    if (myG > oppG) {
      unbeatenStreak += 1;
      if (winStreak === unbeatenStreak - 1) {
        winStreak += 1;
      }
    } else if (myG === oppG) {
      unbeatenStreak += 1;
      // win streak ends here, keep scanning unbeaten streak
      break;
    } else {
      break;
    }
  }

  // Continue scanning strictly for unbeaten streak if stopped at a draw
  if (unbeatenStreak > winStreak) {
    unbeatenStreak = 0;
    for (let i = played.length - 1; i >= 0; i -= 1) {
      const f = played[i];
      const r = f.result!;
      const isHome = f.homeTeamId === clubId;
      const myG = isHome ? r.homeGoals : r.awayGoals;
      const oppG = isHome ? r.awayGoals : r.homeGoals;
      if (myG >= oppG) {
        unbeatenStreak += 1;
      } else {
        break;
      }
    }
  }

  return { winStreak, unbeatenStreak };
}

/**
 * Collects all former user-club players (sold, traded, released) and hijacked targets
 * across the current season & dynasty, excluding anyone currently in the user's squad.
 */
export function collectRevengeTargetIds(params: {
  season: SeasonState;
  dynasty?: DynastyCareerState | null;
  currentSquadIds: ReadonlySet<string>;
}): Map<string, 'sold' | 'released' | 'hijacked'> {
  const { season, dynasty, currentSquadIds } = params;
  const map = new Map<string, 'sold' | 'released' | 'hijacked'>();

  const register = (id: string | undefined, reason: 'sold' | 'released' | 'hijacked') => {
    if (!id || currentSquadIds.has(id)) return;
    // Preserve stronger narrative priority: sold > hijacked > released
    const prev = map.get(id);
    if (!prev || (prev === 'released' && reason !== 'released')) {
      map.set(id, reason);
    }
  };

  for (const id of season.departedPlayerIds ?? []) {
    register(id, 'released');
  }
  for (const id of season.userReleasedFaIds ?? []) {
    register(id, 'released');
  }
  for (const rec of season.departedCorePlayers ?? []) {
    register(rec.playerId, 'sold');
  }
  for (const ev of season.rivalBetrayalEvents ?? []) {
    register(ev.playerId, 'sold');
  }
  for (const h of season.transferMarket?.history ?? []) {
    register(h.outPlayer?.id, 'sold');
  }
  for (const tr of season.transferMarket?.tradeHistory ?? []) {
    for (const sent of tr.sentPlayers ?? []) {
      register(sent?.id, 'sold');
    }
  }
  for (const id of season.hijackedOutPlayerIds ?? []) {
    register(id, 'hijacked');
  }
  for (const cue of season.recentMarketNewsCues ?? []) {
    if (cue.kind === 'hijack_stolen') {
      register(cue.playerId, 'hijacked');
    } else if (cue.kind === 'big_cash_sale') {
      register(cue.playerId, 'sold');
    }
  }
  if (dynasty?.dynastyPlayerLedger) {
    for (const pid of Object.keys(dynasty.dynastyPlayerLedger)) {
      register(pid, 'sold');
    }
  }

  return map;
}

/**
 * Evaluates whether the upcoming solo match qualifies as a Big Match Spotlight.
 * Returns `null` for ordinary mid/lower-table fixtures (strictly ~4~6 league matches/season
 * plus Cup SF/Final & UCL Knockouts R16~Final).
 *
 * Priority order:
 * 1) ⚔️ 친정팀 복수전 (former user player / hijacked target on opponent roster)
 * 2) 🔥 6포인트 매치 (League 8R+, both TOP 4 or top-6 title contenders within 4 pts)
 * 3) 🏆 무패 저지전 (League 6R+, either side on 6+ win streak or 8+ unbeaten streak)
 * 4) ✨ 토너먼트 빅매치 (Cup SF/Final, UCL R16~Final)
 */
export function evaluateBigMatchSpotlight(params: {
  season: SeasonState;
  dynasty?: DynastyCareerState | null;
  userSquad: readonly (Player | null)[];
  opponentClub: Club;
  opponentRoster: readonly Player[];
  competition: 'league' | 'cup' | 'ucl';
  round: number;
  cupStage?: CupStageId | null;
  uclStage?: UclPhaseStage | null;
  isStoryMode?: boolean;
  isMultiplayer?: boolean;
}): BigMatchSpotlightInfo | null {
  const {
    season,
    dynasty = null,
    userSquad,
    opponentClub,
    opponentRoster,
    competition,
    round,
    cupStage = null,
    uclStage = null,
    isStoryMode = false,
    isMultiplayer = false,
  } = params;

  if (isStoryMode || isMultiplayer) {
    return null;
  }

  const currentSquadIds = new Set(
    userSquad.filter((p): p is Player => p !== null).map((p) => p.id),
  );
  const opponentAce = findOpponentAceStarter(opponentRoster);

  // 1) ⚔️ 친정팀 복수전
  const revengeMap = collectRevengeTargetIds({
    season,
    dynasty,
    currentSquadIds,
  });
  const revengePlayers: RevengeTargetPlayerInfo[] = [];
  for (const p of opponentRoster) {
    const reason = revengeMap.get(p.id);
    if (reason) {
      revengePlayers.push({
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        ovr: p.ovr,
        reason,
      });
    }
  }
  if (revengePlayers.length > 0) {
    revengePlayers.sort((a, b) => b.ovr - a.ovr);
    const primary = revengePlayers[0];
    const reasonLabel =
      primary.reason === 'hijacked'
        ? '하이재킹으로 놓친'
        : primary.reason === 'released'
          ? '우리 팀이 방출했던'
          : '우리 팀이 매각했던';
    return {
      tag: 'revenge',
      icon: '⚔️',
      badgeLabel: '친정팀 복수전',
      headline: `${primary.playerName} (${primary.position} · OVR ${primary.ovr}) 친정팀 격돌`,
      subtext: `${reasonLabel} ${primary.playerName}이(가) ${opponentClub.name} 유니폼을 입고 맞섭니다.`,
      opponentClubId: opponentClub.id,
      opponentClubName: opponentClub.name,
      competition,
      round,
      revengePlayers,
      opponentAce,
    };
  }

  // 2) 🔥 6포인트 매치 (League 8R+, both TOP 4 or title-race rivals within 4 pts)
  if (competition === 'league' && round >= 8) {
    const userIdx = season.standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    const oppIdx = season.standings.findIndex((r) => r.teamId === opponentClub.id);
    if (userIdx !== -1 && oppIdx !== -1) {
      const userRank = userIdx + 1;
      const oppRank = oppIdx + 1;
      const userPts = season.standings[userIdx].points;
      const oppPts = season.standings[oppIdx].points;
      const leaderPts = season.standings[0]?.points ?? Math.max(userPts, oppPts);
      const ptsDiff = Math.abs(userPts - oppPts);
      const bothTop4 = userRank <= 4 && oppRank <= 4;
      const closeTitleRace =
        userRank <= 6 &&
        oppRank <= 6 &&
        ptsDiff <= 4 &&
        leaderPts - Math.min(userPts, oppPts) <= 6;

      if (bothTop4 || closeTitleRace) {
        return {
          tag: 'six_pointer',
          icon: '🔥',
          badgeLabel: '6포인트 매치',
          headline: `${userRank}위 vs ${oppRank}위 · 선두권 정면 충돌`,
          subtext: `승점 차 ${ptsDiff}점 — 오늘 결과가 우승·챔스 판도를 가릅니다.`,
          opponentClubId: opponentClub.id,
          opponentClubName: opponentClub.name,
          competition,
          round,
          opponentAce,
        };
      }
    }
  }

  // 3) 🏆 무패 저지전 (League 6R+, 6+ win streak or 8+ unbeaten streak)
  if (competition === 'league' && round >= 6) {
    const userStreak = computeClubLeagueStreaks(season.fixtures, USER_CLUB_ID);
    const oppStreak = computeClubLeagueStreaks(season.fixtures, opponentClub.id);
    const oppHot = oppStreak.winStreak >= 6 || oppStreak.unbeatenStreak >= 8;
    const userHot = userStreak.winStreak >= 6 || userStreak.unbeatenStreak >= 8;

    if (oppHot || userHot) {
      const streakSummary = oppHot
        ? oppStreak.winStreak >= 6
          ? `${opponentClub.name} ${oppStreak.winStreak}연승 저지 도전`
          : `${opponentClub.name} ${oppStreak.unbeatenStreak}경기 무패 행진 저지`
        : userStreak.winStreak >= 6
          ? `우리 팀 ${userStreak.winStreak}연승 기록 수성전`
          : `우리 팀 ${userStreak.unbeatenStreak}경기 무패 행진 수성전`;
      return {
        tag: 'unbeaten_clash',
        icon: '🏆',
        badgeLabel: '무패 저지전',
        headline: streakSummary,
        subtext: oppHot
          ? `파죽지세의 ${opponentClub.name}을(를) 꺾고 기세를 꺾을 절호의 기회입니다.`
          : `거침없는 상승세를 이어갈지, 상대의 총력 저지에 막힐지 결정됩니다.`,
        opponentClubId: opponentClub.id,
        opponentClubName: opponentClub.name,
        competition,
        round,
        opponentAce,
        streakSummary,
      };
    }
  }

  // 4) ✨ 토너먼트 빅매치 (Cup SF/Final, UCL R16~Final)
  const isCupBig =
    competition === 'cup' && (cupStage === 'sf' || cupStage === 'final');
  const isUclBig =
    competition === 'ucl' &&
    (uclStage === 'r16' ||
      uclStage === 'qf' ||
      uclStage === 'sf' ||
      uclStage === 'final');

  if (isCupBig || isUclBig) {
    const stageText = isCupBig
      ? cupStage === 'final'
        ? '자국 컵 결승전'
        : '자국 컵 4강전'
      : uclStage === 'final'
        ? 'UCL 결승전'
        : uclStage === 'sf'
          ? 'UCL 4강 토너먼트'
          : uclStage === 'qf'
            ? 'UCL 8강 토너먼트'
            : 'UCL 16강 토너먼트';
    return {
      tag: 'knockout',
      icon: '✨',
      badgeLabel: '토너먼트 빅매치',
      headline: `${stageText} · ${opponentClub.name}전`,
      subtext: '단 한 번의 전술적 승부수가 토너먼트의 운명을 바꿀 수 있습니다.',
      opponentClubId: opponentClub.id,
      opponentClubName: opponentClub.name,
      competition,
      round,
      opponentAce,
    };
  }

  return null;
}

/**
 * Generates a concise 1-line post-match note reporting revenge-player performance
 * and/or whether the chosen pre-match gambit paid off.
 */
export function buildSpotlightPostMatchSummary(params: {
  spotlight: BigMatchSpotlightInfo | null;
  gambit?: PreMatchGambitId | null;
  matchResult: MatchResult;
  userClubId?: string;
}): string | null {
  const { spotlight, gambit, matchResult, userClubId = USER_CLUB_ID } = params;
  if (!spotlight && (!gambit || gambit === 'none')) return null;

  const isUserHome = matchResult.homeTeamId === userClubId;
  const userGoals = isUserHome ? matchResult.homeGoals : matchResult.awayGoals;
  const oppGoals = isUserHome ? matchResult.awayGoals : matchResult.homeGoals;
  const htUserGoals = isUserHome
    ? (matchResult.halftimeHomeGoals ?? Math.floor(userGoals / 2))
    : (matchResult.halftimeAwayGoals ?? Math.floor(userGoals / 2));
  const userWon = matchResult.extraTime
    ? matchResult.extraTime.winnerTeamId === userClubId
    : userGoals > oppGoals;
  const userNotLost = userWon || userGoals === oppGoals;

  const parts: string[] = [];

  if (spotlight?.tag === 'revenge' && spotlight.revengePlayers?.[0]) {
    const rev = spotlight.revengePlayers[0];
    const revRating = matchResult.playerRatings.find(
      (r) => r.playerId === rev.playerId,
    );
    const revGoals = revRating?.goals ?? 0;
    const revAssists = revRating?.assists ?? 0;
    if (revGoals > 0) {
      parts.push(
        `⚔️ 복수전 변수: 전 소속 선수 ${rev.playerName}에게 ${revGoals}골을 허용했습니다.`,
      );
    } else if (revAssists > 0) {
      parts.push(
        `⚔️ 복수전 변수: 전 소속 선수 ${rev.playerName}이(가) ${revAssists}도움으로 존재감을 드러냈습니다.`,
      );
    } else {
      parts.push(
        `⚔️ 복수전 완벽 봉쇄: 전 소속 선수 ${rev.playerName}을(를) 무득점으로 침묵시켰습니다.`,
      );
    }
  }

  if (gambit && gambit !== 'none') {
    if (gambit === 'high_press_h1') {
      if (htUserGoals >= 1 && userNotLost) {
        parts.push('⚡ 전반 강압박 적중! 초반 공세로 기선을 제압했습니다.');
      } else if (!userNotLost) {
        parts.push('⚡ 전반 강압박 역풍: 후반 체력 저하 여파를 넘지 못했습니다.');
      } else {
        parts.push('⚡ 전반 강압박 가동: 후반 체력 부담을 버텨내며 승부를 마쳤습니다.');
      }
    } else if (gambit === 'mark_ace') {
      const ace = spotlight?.opponentAce;
      const aceRating = ace
        ? matchResult.playerRatings.find((r) => r.playerId === ace.playerId)
        : undefined;
      if (ace && aceRating && aceRating.goals === 0 && aceRating.rating <= 6.8) {
        parts.push(
          `🔒 에이스 마크 적중! ${ace.playerName}을(를) 평점 ${aceRating.rating.toFixed(1)}으로 묶었습니다.`,
        );
      } else if (ace && aceRating && aceRating.goals > 0) {
        parts.push(
          `🔒 에이스 마크 고전: 집중 견제 속에서도 ${ace.playerName}이(가) 득점을 올렸습니다.`,
        );
      } else {
        parts.push('🔒 에이스 대인 마크 가동: 상대 핵심 공격 루트를 집중 견제했습니다.');
      }
    } else if (gambit === 'pragmatic_counter') {
      if (oppGoals <= 1 && userNotLost) {
        parts.push(
          `🛡️ 실리 역습 적중! ${oppGoals === 0 ? '무실점 수비' : '최소 실점'}로 실리를 챙겼습니다.`,
        );
      } else {
        parts.push('🛡️ 실리 역습 가동: 수비 블록이 뚫리며 역습 시나리오가 흔들렸습니다.');
      }
    }
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}
