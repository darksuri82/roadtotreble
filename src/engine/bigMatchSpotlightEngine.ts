import type { DynastyCareerState } from '../types/dynasty';
import type {
  BigMatchSpotlightInfo,
  PreMatchGambitId,
  RevengeTargetPlayerInfo,
  SeasonState,
} from '../types/game';
import type {
  Club,
  Fixture,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player } from '../types/player';
import type { CupStageId } from '../types/cup';
import type { UclPhaseStage } from '../types/ucl';
import { computeAwardScore } from './awardsEngine';
import { USER_CLUB_ID } from './matchEngine';

/** v12.20.0 Elite Spotlight Rarity & Cap Constants (targets ~6~8 matches/season) */
export const SPOTLIGHT_LEAGUE_SEASON_CAP = 5;
export const SPOTLIGHT_TOTAL_SEASON_CAP = 8;
export const SPOTLIGHT_LEAGUE_COOLDOWN_ROUNDS = 3;
export const SPOTLIGHT_REVENGE_MIN_OVR = 88;
export const SPOTLIGHT_STRONG_OPPONENT_MAX_RANK = 5;
export const SPOTLIGHT_STRONG_OPPONENT_MIN_AVG_OVR = 84;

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

export interface LeagueMvpCandidateRank {
  mvpRank: number;
  stats: PlayerSeasonStats;
  score: number;
}

/**
 * Computes real-time League MVP TOP 5 candidates using the exact Season MVP formula
 * (`computeAwardScore` from `awardsEngine.ts`) for League 14R+.
 */
export function computeLeagueMvpTop5(params: {
  allPlayerStats: Record<string, PlayerSeasonStats>;
  standings: readonly StandingRow[];
  round: number;
}): LeagueMvpCandidateRank[] {
  const { allPlayerStats, standings, round } = params;
  const minApps = Math.max(8, Math.floor(round * 0.55));
  const teamRankById = new Map<string, number>();
  standings.forEach((row, idx) => teamRankById.set(row.teamId, idx + 1));

  const qualified = Object.values(allPlayerStats).filter(
    (st) => st.appearances >= minApps,
  );
  if (qualified.length === 0) return [];

  const scored = qualified
    .map((stats) => ({
      stats,
      score: Math.round(computeAwardScore(stats, teamRankById) * 100) / 100,
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.stats.avgRating - a.stats.avgRating ||
        b.stats.goals + b.stats.assists - (a.stats.goals + a.stats.assists) ||
        b.stats.momCount - a.stats.momCount,
    )
    .slice(0, 5);

  return scored.map((entry, idx) => ({
    mvpRank: idx + 1,
    stats: entry.stats,
    score: entry.score,
  }));
}

function isPlayerUnavailableByInjury(
  season: SeasonState,
  playerId: string,
): boolean {
  const injury = season.playerConditions?.[playerId]?.injury;
  return Boolean(injury && injury.matchesRemaining > 0);
}

/**
 * Evaluates whether the upcoming solo match qualifies as an Elite Big Match Spotlight.
 * Strictly curated to ~6~8 matches per season via league cap (5), total cap (8, Finals exempt),
 * and 3-round league cooldown (33R+ 1st vs 2nd within 3 pts exempt).
 *
 * Priority order:
 * 1) ✨ 토너먼트 빅매치 (Cup SF/Final · UCL SF Leg 2 or single-leg / Final — Finals exempt from total cap)
 * [League Common Gate: leagueCount < 5 && totalCount < 8 && (3R cooldown OR 33R+ 1v2 <=3pt)]
 * 2) ⚔️ 월드클래스 친정팀 복수전 (former/hijacked OVR 88+ or Legend on opponent active roster, 1x/player/season)
 * 3) 🔥 우승 결정전 (14R+ 1v2 <=6pt, OR 22R+ both TOP 3 within 5pt of leader; 33R+ 1v2 <=3pt bypasses cooldown)
 * 4) 🌟 리그 MVP 후보 맞대결 (14R+, both clubs have MVP TOP 5 candidate with at least one TOP 3, 1x/club/season)
 * 5) 🏆 강호 무패 저지전 (10R+, strong opponent rank <= 5 or starter avg OVR >= 84; opp 6W/8U or user 7W/10U)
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
  uclLeg?: 1 | 2 | null;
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
    uclLeg,
    isStoryMode = false,
    isMultiplayer = false,
  } = params;

  if (isStoryMode || isMultiplayer) {
    return null;
  }

  const opponentAce = findOpponentAceStarter(opponentRoster);
  const spotlightTotalCount = season.spotlightTotalCount ?? 0;

  // 1) ✨ 토너먼트 빅매치 — Cup SF/Final & UCL SF Leg 2 (or single-leg) / Final ONLY
  if (competition === 'cup' || competition === 'ucl') {
    const isCupFinal = competition === 'cup' && cupStage === 'final';
    const isCupSf = competition === 'cup' && cupStage === 'sf';
    const isUclFinal = competition === 'ucl' && uclStage === 'final';
    const resolvedUclLeg =
      uclLeg !== undefined
        ? uclLeg
        : competition === 'ucl'
          ? (season.ucl?.knockoutLeg ?? null)
          : null;
    const isUclSfDecider =
      competition === 'ucl' &&
      uclStage === 'sf' &&
      (resolvedUclLeg === 2 || resolvedUclLeg === null);

    const isFinal = isCupFinal || isUclFinal;
    const isSemiDecider = isCupSf || isUclSfDecider;

    if (
      isFinal ||
      (isSemiDecider && spotlightTotalCount < SPOTLIGHT_TOTAL_SEASON_CAP)
    ) {
      const stageText = isCupFinal
        ? '자국 컵 결승전'
        : isCupSf
          ? '자국 컵 4강전'
          : isUclFinal
            ? 'UCL 결승전'
            : resolvedUclLeg === 2
              ? 'UCL 4강 2차전'
              : 'UCL 4강 결정전';
      return {
        tag: 'knockout',
        icon: '✨',
        badgeLabel: '토너먼트 빅매치',
        headline: `${stageText} · ${opponentClub.name}전`,
        subtext: isFinal
          ? '트로피의 주인을 가리는 최후의 결전 — 직접 2D 지휘로 우승컵을 들어 올리세요.'
          : '결승 진출을 가르는 운명의 토너먼트 결정전입니다.',
        opponentClubId: opponentClub.id,
        opponentClubName: opponentClub.name,
        competition,
        round,
        mandatoryLive2D: true,
        opponentAce,
      };
    }

    // Cup R16/QF, UCL League Phase/Playoff/R16/QF/SF Leg 1 remain normal matches
    return null;
  }

  // League Common Gate: strict league cap (5), total cap (8), and 3R cooldown
  const spotlightLeagueCount = season.spotlightLeagueCount ?? 0;
  if (
    spotlightLeagueCount >= SPOTLIGHT_LEAGUE_SEASON_CAP ||
    spotlightTotalCount >= SPOTLIGHT_TOTAL_SEASON_CAP
  ) {
    return null;
  }

  const lastLeagueRound = season.lastLeagueSpotlightRound ?? null;
  const cooldownOk =
    lastLeagueRound === null ||
    round - lastLeagueRound >= SPOTLIGHT_LEAGUE_COOLDOWN_ROUNDS;

  const userIdx = season.standings.findIndex((r) => r.teamId === USER_CLUB_ID);
  const oppIdx = season.standings.findIndex((r) => r.teamId === opponentClub.id);
  const userRank = userIdx !== -1 ? userIdx + 1 : null;
  const oppRank = oppIdx !== -1 ? oppIdx + 1 : null;
  const userPts = userIdx !== -1 ? season.standings[userIdx].points : 0;
  const oppPts = oppIdx !== -1 ? season.standings[oppIdx].points : 0;
  const leaderPts = season.standings[0]?.points ?? Math.max(userPts, oppPts);
  const ptsDiff = Math.abs(userPts - oppPts);
  const isTopTwo =
    (userRank === 1 && oppRank === 2) || (userRank === 2 && oppRank === 1);
  const isTitleDeciderCooldownBypass =
    round >= 33 && isTopTwo && ptsDiff <= 3;

  if (!cooldownOk && !isTitleDeciderCooldownBypass) {
    return null;
  }

  // 2) ⚔️ 월드클래스 친정팀 복수전 (OVR >= 88 or Legend only, 1x/player/season)
  if (cooldownOk) {
    const currentSquadIds = new Set(
      userSquad.filter((p): p is Player => p !== null).map((p) => p.id),
    );
    const revengeMap = collectRevengeTargetIds({
      season,
      dynasty,
      currentSquadIds,
    });
    const triggeredRevengeIds = new Set(season.spotlightRevengeTriggeredIds ?? []);
    const matchedRevenge: Array<{
      isStarter: boolean;
      info: RevengeTargetPlayerInfo;
    }> = [];

    opponentRoster.forEach((p, idx) => {
      const reason = revengeMap.get(p.id);
      if (!reason) return;
      if (p.ovr < SPOTLIGHT_REVENGE_MIN_OVR && p.isLegend !== true) return;
      if (triggeredRevengeIds.has(p.id)) return;
      if (isPlayerUnavailableByInjury(season, p.id)) return;
      matchedRevenge.push({
        isStarter: idx < 11,
        info: {
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          ovr: p.ovr,
          reason,
        },
      });
    });

    if (matchedRevenge.length > 0) {
      matchedRevenge.sort(
        (a, b) =>
          (a.isStarter ? 0 : 1) - (b.isStarter ? 0 : 1) ||
          b.info.ovr - a.info.ovr,
      );
      const revengePlayers = matchedRevenge.map((m) => m.info);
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
        badgeLabel: '월드클래스 복수전',
        headline: `${primary.playerName} (${primary.position} · OVR ${primary.ovr}) 친정팀 격돌`,
        subtext: `${reasonLabel} 월드클래스 ${primary.playerName}이(가) ${opponentClub.name} 유니폼을 입고 맞섭니다.`,
        opponentClubId: opponentClub.id,
        opponentClubName: opponentClub.name,
        competition,
        round,
        mandatoryLive2D: true,
        revengePlayers,
        opponentAce,
      };
    }
  }

  // 3) 🔥 우승 결정전 (League 14R+ 1v2 within 6pts, OR 22R+ both TOP 3 within 5pts of leader)
  if (round >= 14 && userRank !== null && oppRank !== null) {
    const isTopTwoClash = isTopTwo && ptsDiff <= 6;
    const isLateTop3Clash =
      round >= 22 &&
      userRank <= 3 &&
      oppRank <= 3 &&
      leaderPts - userPts <= 5 &&
      leaderPts - oppPts <= 5;

    if (
      isTitleDeciderCooldownBypass ||
      (cooldownOk && (isTopTwoClash || isLateTop3Clash))
    ) {
      return {
        tag: 'six_pointer',
        icon: '🔥',
        badgeLabel: '우승 결정전',
        headline: isTitleDeciderCooldownBypass
          ? `1위 vs 2위 · 승점 ${ptsDiff}점 차 우승 결정전`
          : `${userRank}위 vs ${oppRank}위 · 우승 분수령 정면 충돌`,
        subtext: `승점 차 ${ptsDiff}점 — 오늘 결과가 시즌 우승 트로피의 향방을 가릅니다.`,
        opponentClubId: opponentClub.id,
        opponentClubName: opponentClub.name,
        competition,
        round,
        mandatoryLive2D: true,
        opponentAce,
      };
    }
  }

  // If cooldown was not met (only reached here if 33R+ bypass didn't trigger), block 4) and 5)
  if (!cooldownOk) {
    return null;
  }

  // 4) 🌟 리그 MVP 후보 맞대결 (League 14R+, both clubs have MVP TOP 5 & at least one TOP 3, 1x/club/season)
  if (round >= 14) {
    const triggeredMvpClubIds = new Set(
      season.spotlightMvpDuelTriggeredClubIds ?? [],
    );
    if (!triggeredMvpClubIds.has(opponentClub.id)) {
      const mvpTop5 = computeLeagueMvpTop5({
        allPlayerStats: season.allPlayerStats,
        standings: season.standings,
        round,
      });
      if (mvpTop5.length >= 2) {
        const availableUserIds = new Set(
          userSquad
            .filter(
              (p): p is Player =>
                p !== null && !isPlayerUnavailableByInjury(season, p.id),
            )
            .map((p) => p.id),
        );
        const availableOppIds = new Set(
          opponentRoster
            .filter((p) => !isPlayerUnavailableByInjury(season, p.id))
            .map((p) => p.id),
        );

        const userMvp = mvpTop5.find((c) =>
          availableUserIds.has(c.stats.playerId),
        );
        const oppMvp = mvpTop5.find((c) =>
          availableOppIds.has(c.stats.playerId),
        );

        if (
          userMvp &&
          oppMvp &&
          Math.min(userMvp.mvpRank, oppMvp.mvpRank) <= 3
        ) {
          return {
            tag: 'mvp_duel',
            icon: '🌟',
            badgeLabel: 'MVP 맞대결',
            headline: `리그 MVP ${userMvp.mvpRank}위 ${userMvp.stats.playerName} vs ${oppMvp.mvpRank}위 ${oppMvp.stats.playerName} · MVP 맞대결`,
            subtext: `시즌 MVP 레이스 최정상 두 에이스가 ${opponentClub.name}전에서 정면 격돌합니다.`,
            opponentClubId: opponentClub.id,
            opponentClubName: opponentClub.name,
            competition,
            round,
            mandatoryLive2D: true,
            opponentAce,
            mvpDuel: {
              userPlayer: {
                playerId: userMvp.stats.playerId,
                playerName: userMvp.stats.playerName,
                position: userMvp.stats.position,
                mvpRank: userMvp.mvpRank,
                goals: userMvp.stats.goals,
                assists: userMvp.stats.assists,
                avgRating: Math.round(userMvp.stats.avgRating * 100) / 100,
              },
              opponentPlayer: {
                playerId: oppMvp.stats.playerId,
                playerName: oppMvp.stats.playerName,
                position: oppMvp.stats.position,
                mvpRank: oppMvp.mvpRank,
                goals: oppMvp.stats.goals,
                assists: oppMvp.stats.assists,
                avgRating: Math.round(oppMvp.stats.avgRating * 100) / 100,
              },
            },
          };
        }
      }
    }
  }

  // 5) 🏆 강호 무패 저지전 (League 10R+, strong opponent rank <= 5 OR starter avg OVR >= 84)
  if (round >= 10) {
    const oppStarters = opponentRoster.slice(0, 11);
    const oppStarterAvgOvr =
      oppStarters.length > 0
        ? Math.round(
            (oppStarters.reduce((acc, p) => acc + p.ovr, 0) /
              oppStarters.length) *
              10,
          ) / 10
        : Math.round(
            ((opponentClub.att + opponentClub.mid + opponentClub.def) / 3) * 10,
          ) / 10;
    const isStrongOpponent =
      (oppRank !== null && oppRank <= SPOTLIGHT_STRONG_OPPONENT_MAX_RANK) ||
      oppStarterAvgOvr >= SPOTLIGHT_STRONG_OPPONENT_MIN_AVG_OVR;

    if (isStrongOpponent) {
      const userStreak = computeClubLeagueStreaks(season.fixtures, USER_CLUB_ID);
      const oppStreak = computeClubLeagueStreaks(season.fixtures, opponentClub.id);
      const oppHot = oppStreak.winStreak >= 6 || oppStreak.unbeatenStreak >= 8;
      const userHot = userStreak.winStreak >= 7 || userStreak.unbeatenStreak >= 10;

      if (oppHot || userHot) {
        const streakSummary = oppHot
          ? oppStreak.winStreak >= 6
            ? `강호 ${opponentClub.name} ${oppStreak.winStreak}연승 저지전`
            : `강호 ${opponentClub.name} ${oppStreak.unbeatenStreak}경기 무패 저지전`
          : userStreak.winStreak >= 7
            ? `강호 ${opponentClub.name} 상대 ${userStreak.winStreak}연승 수성전`
            : `강호 ${opponentClub.name} 상대 ${userStreak.unbeatenStreak}경기 무패 수성전`;
        return {
          tag: 'unbeaten_clash',
          icon: '🏆',
          badgeLabel: '강호 무패 저지전',
          headline: streakSummary,
          subtext: oppHot
            ? `파죽지세 강호 ${opponentClub.name}의 연승·무패 행진을 정면으로 끊어낼 승부입니다.`
            : `거침없는 상승세가 진짜 강호 ${opponentClub.name}을(를) 상대로 시험대에 오릅니다.`,
          opponentClubId: opponentClub.id,
          opponentClubName: opponentClub.name,
          competition,
          round,
          mandatoryLive2D: true,
          opponentAce,
          streakSummary,
        };
      }
    }
  }

  return null;
}

/**
 * Pure helper called ONCE when a user match actually completes.
 * Updates season spotlight counters/cooldown/dedup records without mutating input.
 */
export function recordCompletedSpotlightMatch(
  season: SeasonState,
  spotlight: BigMatchSpotlightInfo | null | undefined,
): Pick<
  SeasonState,
  | 'spotlightLeagueCount'
  | 'spotlightTotalCount'
  | 'lastLeagueSpotlightRound'
  | 'spotlightRevengeTriggeredIds'
  | 'spotlightMvpDuelTriggeredClubIds'
> {
  const prevLeagueCount = season.spotlightLeagueCount ?? 0;
  const prevTotalCount = season.spotlightTotalCount ?? 0;
  const prevLastLeagueRound = season.lastLeagueSpotlightRound ?? null;
  const prevRevengeIds = season.spotlightRevengeTriggeredIds ?? [];
  const prevMvpClubIds = season.spotlightMvpDuelTriggeredClubIds ?? [];

  if (!spotlight) {
    return {
      spotlightLeagueCount: prevLeagueCount,
      spotlightTotalCount: prevTotalCount,
      lastLeagueSpotlightRound: prevLastLeagueRound,
      spotlightRevengeTriggeredIds: prevRevengeIds,
      spotlightMvpDuelTriggeredClubIds: prevMvpClubIds,
    };
  }

  const nextTotalCount = prevTotalCount + 1;
  const isLeague = spotlight.competition === 'league';
  const nextLeagueCount = isLeague ? prevLeagueCount + 1 : prevLeagueCount;
  const nextLastLeagueRound = isLeague ? spotlight.round : prevLastLeagueRound;

  let nextRevengeIds = prevRevengeIds;
  if (spotlight.tag === 'revenge' && spotlight.revengePlayers?.[0]) {
    const primaryId = spotlight.revengePlayers[0].playerId;
    if (!prevRevengeIds.includes(primaryId)) {
      nextRevengeIds = [...prevRevengeIds, primaryId];
    }
  }

  let nextMvpClubIds = prevMvpClubIds;
  if (spotlight.tag === 'mvp_duel') {
    if (!prevMvpClubIds.includes(spotlight.opponentClubId)) {
      nextMvpClubIds = [...prevMvpClubIds, spotlight.opponentClubId];
    }
  }

  return {
    spotlightLeagueCount: nextLeagueCount,
    spotlightTotalCount: nextTotalCount,
    lastLeagueSpotlightRound: nextLastLeagueRound,
    spotlightRevengeTriggeredIds: nextRevengeIds,
    spotlightMvpDuelTriggeredClubIds: nextMvpClubIds,
  };
}

/**
 * Single source of truth for whether skipping / auto-simming must be blocked
 * because the upcoming match is a mandatory Live 2D Big Match Spotlight.
 * Strictly isolated to solo career/dynasty (never blocks Story Mode or Multiplayer).
 */
export function shouldBlockSkipForSpotlight(
  spotlight: BigMatchSpotlightInfo | null | undefined,
  options?: { isStoryMode?: boolean; isMultiplayer?: boolean },
): boolean {
  if (options?.isStoryMode || options?.isMultiplayer) return false;
  return Boolean(spotlight?.mandatoryLive2D);
}

/**
 * Formats the prominent toast/banner message shown when batch skip or auto-advance
 * halts right before a mandatory 2D Big Match Spotlight.
 */
export function formatSpotlightSkipStopMessage(
  spotlight: BigMatchSpotlightInfo,
): string {
  return `🔥 [${spotlight.icon} ${spotlight.badgeLabel}] ${spotlight.headline} 도착! 이 경기는 2D 생중계로 직접 지휘해야 합니다.`;
}

/**
 * Generates a concise 1-line post-match note reporting revenge-player performance,
 * MVP duel verdict, and/or whether the chosen pre-match gambit paid off.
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

  if (spotlight?.tag === 'mvp_duel' && spotlight.mvpDuel) {
    const { userPlayer, opponentPlayer } = spotlight.mvpDuel;
    const uRating = matchResult.playerRatings.find(
      (r) => r.playerId === userPlayer.playerId,
    );
    const oRating = matchResult.playerRatings.find(
      (r) => r.playerId === opponentPlayer.playerId,
    );
    const fmt = (r: NonNullable<typeof uRating>) => {
      const pts: string[] = [];
      if (r.goals > 0) pts.push(`${r.goals}골`);
      if (r.assists > 0) pts.push(`${r.assists}도움`);
      const extra = pts.length > 0 ? ` · ${pts.join(' ')}` : '';
      return `★${r.rating.toFixed(1)}${extra}`;
    };
    if (uRating && oRating) {
      const uScore = uRating.rating + (uRating.goals + uRating.assists) * 0.4;
      const oScore = oRating.rating + (oRating.goals + oRating.assists) * 0.4;
      if (uScore > oScore + 0.15) {
        parts.push(
          `🌟 MVP 맞대결 판정승: ${userPlayer.playerName}(${fmt(uRating)})이(가) ${opponentPlayer.playerName}(${fmt(oRating)})을(를) 제압했습니다.`,
        );
      } else if (oScore > uScore + 0.15) {
        parts.push(
          `🌟 MVP 맞대결 열세: ${opponentPlayer.playerName}(${fmt(oRating)})이(가) ${userPlayer.playerName}(${fmt(uRating)})보다 돋보였습니다.`,
        );
      } else {
        parts.push(
          `🌟 MVP 맞대결 백중세: ${userPlayer.playerName}(${fmt(uRating)})과 ${opponentPlayer.playerName}(${fmt(oRating)})이(가) 팽팽히 맞섰습니다.`,
        );
      }
    } else if (uRating) {
      parts.push(
        `🌟 MVP 맞대결: ${userPlayer.playerName}이(가) ${fmt(uRating)} 활약을 펼쳤습니다.`,
      );
    } else {
      parts.push(
        `🌟 MVP 맞대결: ${userPlayer.playerName} vs ${opponentPlayer.playerName} 정면 승부가 마무리되었습니다.`,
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
