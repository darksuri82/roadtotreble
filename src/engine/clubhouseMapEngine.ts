import { getPlayerAttributes } from './attributeEngine';
import { PREMONITION_PROGRESS_THRESHOLD } from './awakeningEngine';
import {
  clampMorale,
  createDefaultCondition,
  createDefaultManagerEventsState,
  isPlayerActivelyInjured,
} from './conditionEngine';
import { getYouthScoutReport } from './youthAcademyEngine';
import type {
  ClubhouseDirection,
  ClubhouseDrillBall,
  ClubhouseDrillGrade,
  ClubhouseDrillKind,
  ClubhouseDrillRewardSummary,
  ClubhouseEncouragementResult,
  ClubhouseMapData,
  ClubhouseNpcBadgeIcon,
  ClubhouseNpcDialogue,
  ClubhouseNpcEntity,
  ClubhouseNpcRoleTag,
  ClubhousePendingInteraction,
  ClubhousePortal,
  ClubhouseSceneBundle,
  ClubhouseSceneId,
  ClubhouseState,
  ClubhouseTimeOfDay,
  ClubhouseTrigger,
  ClubhouseWeather,
  ClubhouseWorld,
  ClubhouseZoneId,
  ClubhouseZoneRect,
  GridPoint,
  GroundTileId,
  NpcSlotSpec,
  OverheadPlacement,
  PropPlacement,
} from '../types/clubhouse';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';
import {
  getFocalFamiliarityKey,
  getRoleFamiliarityKey,
  isDefensiveFocalMode,
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_INITIAL,
  ROLE_FAMILIARITY_MAX,
} from '../types/tactics';
import { CLUBHOUSE_TILE_SIZE } from './clubhousePixelAtlas';
import {
  RPG_DEFAULT_CAMERA_MODE,
  RPG_DESKTOP_FOLLOW_VIEW_H,
  RPG_DESKTOP_FOLLOW_VIEW_W,
  RPG_FOLLOW_VIEW_H,
  RPG_FOLLOW_VIEW_W,
  computeRpgCameraViewport,
  resolveRpgFollowViewSize,
  screenToWorld,
  worldToViewportPct,
  type RpgCameraMode,
  type RpgCameraViewport,
} from './rpgCameraEngine';

export {
  RPG_DEFAULT_CAMERA_MODE,
  RPG_DESKTOP_FOLLOW_VIEW_H,
  RPG_DESKTOP_FOLLOW_VIEW_W,
  RPG_FOLLOW_VIEW_H,
  RPG_FOLLOW_VIEW_W,
  computeRpgCameraViewport,
  resolveRpgFollowViewSize,
  screenToWorld,
  worldToViewportPct,
  type RpgCameraMode,
  type RpgCameraViewport,
};

export const CAMPUS_MAP_WIDTH = 40;
export const CAMPUS_MAP_HEIGHT = 20;
export const CAMPUS_LOGICAL_WIDTH = CAMPUS_MAP_WIDTH * CLUBHOUSE_TILE_SIZE; // 640 (2:1 widescreen)
export const CAMPUS_LOGICAL_HEIGHT = CAMPUS_MAP_HEIGHT * CLUBHOUSE_TILE_SIZE; // 320

export const DRILL_REWARD_COOLDOWN_ROUNDS = 3;

/**
 * Monotonically increasing effective round counter across League + UCL phases so
 * Clubhouse encouragement (1x/round) and 3-round drill cooldown keep progressing
 * smoothly during Champions League matches when league `currentRound` is fixed.
 */
export function getClubhouseEffectiveRound(state: GameState): number {
  const season = state.season;
  if (!season) return 0;
  const leagueRound = Math.max(0, Math.round(season.currentRound ?? 0));
  const ucl = season.ucl;
  if (!ucl || ucl.userParticipated === false) {
    return leagueRound;
  }

  let uclSteps = 0;
  if (ucl.isDirectR16) {
    if (ucl.completed || ucl.stage === 'completed') {
      uclSteps = 7;
    } else if (ucl.stage === 'final') {
      uclSteps = 6;
    } else if (ucl.stage === 'sf') {
      uclSteps = ucl.knockoutLeg === 2 ? 5 : 4;
    } else if (ucl.stage === 'qf') {
      uclSteps = ucl.knockoutLeg === 2 ? 3 : 2;
    } else if (ucl.stage === 'r16') {
      uclSteps = ucl.knockoutLeg === 2 ? 1 : 0;
    }
  } else {
    if (ucl.completed || ucl.stage === 'completed') {
      uclSteps = 17;
    } else if (ucl.stage === 'special_transfer') {
      uclSteps = 0;
    } else if (ucl.stage === 'league_phase') {
      uclSteps = Math.max(0, Math.min(8, Math.floor(ucl.leaguePhaseRound ?? 0)));
    } else if (ucl.stage === 'playoff') {
      uclSteps = ucl.knockoutLeg === 2 ? 9 : 8;
    } else if (ucl.stage === 'r16') {
      uclSteps = ucl.knockoutLeg === 2 ? 11 : 10;
    } else if (ucl.stage === 'qf') {
      uclSteps = ucl.knockoutLeg === 2 ? 13 : 12;
    } else if (ucl.stage === 'sf') {
      uclSteps = ucl.knockoutLeg === 2 ? 15 : 14;
    } else if (ucl.stage === 'final') {
      uclSteps = 16;
    }
  }

  return leagueRound + uclSteps;
}

export const DEFAULT_CLUBHOUSE_STATE: ClubhouseState = {
  lastEncouragedRound: null,
  lastEncouragedPlayerId: null,
  totalEncouragements: 0,
  lastDrillRewardRound: null,
  drillBestScores: { rondo: 0, target: 0 },
  totalDrillsCompleted: 0,
};

/** Safe backward-compatible normalizer for old saves without `clubhouseState` or Phase 2 drill fields. */
export function normalizeClubhouseState(
  raw?: Partial<ClubhouseState> | null,
): ClubhouseState {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_CLUBHOUSE_STATE,
      drillBestScores: { ...DEFAULT_CLUBHOUSE_STATE.drillBestScores },
    };
  }
  const rawBest =
    raw.drillBestScores && typeof raw.drillBestScores === 'object'
      ? raw.drillBestScores
      : null;
  const rondoBest =
    rawBest &&
    typeof rawBest.rondo === 'number' &&
    Number.isFinite(rawBest.rondo) &&
    rawBest.rondo >= 0
      ? Math.round(rawBest.rondo)
      : 0;
  const targetBest =
    rawBest &&
    typeof rawBest.target === 'number' &&
    Number.isFinite(rawBest.target) &&
    rawBest.target >= 0
      ? Math.round(rawBest.target)
      : 0;

  return {
    lastEncouragedRound:
      typeof raw.lastEncouragedRound === 'number' &&
      Number.isFinite(raw.lastEncouragedRound)
        ? Math.round(raw.lastEncouragedRound)
        : null,
    lastEncouragedPlayerId:
      typeof raw.lastEncouragedPlayerId === 'string' &&
      raw.lastEncouragedPlayerId.length > 0
        ? raw.lastEncouragedPlayerId
        : null,
    totalEncouragements:
      typeof raw.totalEncouragements === 'number' &&
      Number.isFinite(raw.totalEncouragements) &&
      raw.totalEncouragements >= 0
        ? Math.round(raw.totalEncouragements)
        : 0,
    lastDrillRewardRound:
      typeof raw.lastDrillRewardRound === 'number' &&
      Number.isFinite(raw.lastDrillRewardRound)
        ? Math.round(raw.lastDrillRewardRound)
        : null,
    drillBestScores: {
      rondo: rondoBest,
      target: targetBest,
    },
    totalDrillsCompleted:
      typeof raw.totalDrillsCompleted === 'number' &&
      Number.isFinite(raw.totalDrillsCompleted) &&
      raw.totalDrillsCompleted >= 0
        ? Math.round(raw.totalDrillsCompleted)
        : 0,
  };
}

export function canEncourageThisRound(
  clubhouseState: Partial<ClubhouseState> | undefined | null,
  currentRound: number,
): boolean {
  const norm = normalizeClubhouseState(clubhouseState);
  return norm.lastEncouragedRound !== currentRound;
}

export function canClaimDrillReward(
  clubhouseState: Partial<ClubhouseState> | undefined | null,
  currentRound: number,
): boolean {
  const norm = normalizeClubhouseState(clubhouseState);
  return (
    norm.lastDrillRewardRound === null ||
    currentRound - norm.lastDrillRewardRound >= DRILL_REWARD_COOLDOWN_ROUNDS
  );
}

export function getDrillCooldownRemaining(
  clubhouseState: Partial<ClubhouseState> | undefined | null,
  currentRound: number,
): number {
  const norm = normalizeClubhouseState(clubhouseState);
  if (norm.lastDrillRewardRound === null) return 0;
  return Math.max(
    0,
    DRILL_REWARD_COOLDOWN_ROUNDS - (currentRound - norm.lastDrillRewardRound),
  );
}

/**
 * Applies the 1x-per-round 1:1 manager encouragement cleanly without stat inflation.
 * - Morale < 5: +1 morale
 * - Morale === 5: mild fatigue/rust relief (consecutiveMatchesPlayed -1 or recoveryMatchesRemaining -1)
 * - Academy youth: motivation boost & round usage without inflating hidden caps
 */
export function applyClubhouseEncouragement(
  state: GameState,
  playerId: string,
): { nextState: GameState; result: ClubhouseEncouragementResult } {
  const season = state.season;
  if (!season) {
    return { nextState: state, result: { applied: false, reason: 'no_season' } };
  }
  const currentRound = getClubhouseEffectiveRound(state);
  const prevClubhouse = normalizeClubhouseState(season.clubhouseState);
  if (!canEncourageThisRound(prevClubhouse, currentRound)) {
    return {
      nextState: state,
      result: { applied: false, reason: 'already_used_this_round' },
    };
  }

  const allSquad = [...state.starters, ...state.bench].filter(
    (p): p is Player => Boolean(p),
  );
  const squadPlayer = allSquad.find((p) => p.id === playerId);
  const academyPlayer = (season.academyYouth ?? []).find(
    (p) => p.id === playerId,
  );

  if (!squadPlayer && !academyPlayer) {
    return {
      nextState: state,
      result: { applied: false, reason: 'player_not_found' },
    };
  }

  const nextClubhouse: ClubhouseState = {
    ...prevClubhouse,
    lastEncouragedRound: currentRound,
    lastEncouragedPlayerId: playerId,
    totalEncouragements: prevClubhouse.totalEncouragements + 1,
  };

  if (!squadPlayer && academyPlayer) {
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          clubhouseState: nextClubhouse,
        },
      },
      result: {
        applied: true,
        rewardType: 'academy_motivation',
        rewardLabel: '오늘 격려 완료',
      },
    };
  }

  const condMap = { ...season.playerConditions };
  const prevCond = condMap[playerId] ?? createDefaultCondition();
  const moraleBefore = prevCond.morale;

  if (moraleBefore < 5) {
    const moraleAfter = clampMorale(moraleBefore + 1);
    condMap[playerId] = {
      ...prevCond,
      morale: moraleAfter,
    };
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          playerConditions: condMap,
          clubhouseState: nextClubhouse,
        },
      },
      result: {
        applied: true,
        rewardType: 'morale',
        rewardLabel: '사기 +1',
        moraleBefore,
        moraleAfter,
      },
    };
  }

  const nextCond = { ...prevCond };
  let rewardLabel = '이미 사기 최고 · 더 오를 수치 없음';
  if (nextCond.consecutiveMatchesPlayed > 0) {
    nextCond.consecutiveMatchesPlayed = Math.max(
      0,
      nextCond.consecutiveMatchesPlayed - 1,
    );
    rewardLabel = '연전 피로 1경기만큼 회복';
  } else if (
    nextCond.injury &&
    nextCond.injury.matchesRemaining === 0 &&
    nextCond.injury.recoveryMatchesRemaining > 0
  ) {
    nextCond.injury = {
      ...nextCond.injury,
      recoveryMatchesRemaining: Math.max(
        0,
        nextCond.injury.recoveryMatchesRemaining - 1,
      ),
    };
    rewardLabel = '컨디션 회복 1경기 단축';
  } else if (nextCond.recentGoalDrought > 0) {
    nextCond.recentGoalDrought = Math.max(0, nextCond.recentGoalDrought - 1);
    rewardLabel = '무득점 부담 완화';
  } else if (nextCond.consecutiveBenchMatches > 0) {
    nextCond.consecutiveBenchMatches = Math.max(
      0,
      nextCond.consecutiveBenchMatches - 1,
    );
    rewardLabel = '벤치 대기 부담 완화';
  }
  condMap[playerId] = nextCond;

  return {
    nextState: {
      ...state,
      season: {
        ...season,
        playerConditions: condMap,
        clubhouseState: nextClubhouse,
      },
    },
    result: {
      applied: true,
      rewardType: 'condition',
      rewardLabel,
      moraleBefore,
      moraleAfter: moraleBefore,
    },
  };
}

export interface ClubhouseDrillCompletionPayload {
  drillKind: ClubhouseDrillKind;
  score: number;
  grade: ClubhouseDrillGrade;
  participantIds?: string[];
}

/**
 * Applies Phase 2 outdoor 20-second drill completion cleanly:
 * - Always updates `drillBestScores` and `totalDrillsCompleted` (unlimited free practice).
 * - Strictly enforces 3-round reward cooldown (`lastDrillRewardRound === null || currentRound - lastDrillRewardRound >= 3`).
 * - C grade NEVER consumes cooldown so players can retry for B/A/S.
 * - NEVER mutates or inflates `ovr`, `attrs`, or `potentialCap` (starters & bench references stay untouched).
 */
export function applyClubhouseDrillResult(
  state: GameState,
  payload: ClubhouseDrillCompletionPayload,
): { nextState: GameState; result: ClubhouseDrillRewardSummary } {
  const season = state.season;
  const safeScore = Math.max(
    0,
    Math.round(Number.isFinite(payload.score) ? payload.score : 0),
  );
  const { drillKind, grade } = payload;

  if (!season) {
    return {
      nextState: state,
      result: {
        applied: false,
        reason: 'no_season',
        drillKind,
        grade,
        score: safeScore,
        previousBest: 0,
        isNewBest: false,
        cooldownRemainingAfter: 0,
        rewardLines: [],
      },
    };
  }

  const currentRound = getClubhouseEffectiveRound(state);
  const prevClubhouse = normalizeClubhouseState(season.clubhouseState);
  const previousBest = prevClubhouse.drillBestScores[drillKind];
  const isNewBest = safeScore > previousBest;
  const nextBestScores = {
    ...prevClubhouse.drillBestScores,
    [drillKind]: Math.max(previousBest, safeScore),
  };

  const rewardEligible = canClaimDrillReward(prevClubhouse, currentRound);
  const baseUpdatedClubhouse: ClubhouseState = {
    ...prevClubhouse,
    drillBestScores: nextBestScores,
    totalDrillsCompleted: prevClubhouse.totalDrillsCompleted + 1,
  };

  if (!rewardEligible) {
    const rem = getDrillCooldownRemaining(prevClubhouse, currentRound);
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          clubhouseState: baseUpdatedClubhouse,
        },
      },
      result: {
        applied: false,
        reason: 'cooldown',
        drillKind,
        grade,
        score: safeScore,
        previousBest,
        isNewBest,
        cooldownRemainingAfter: rem,
        rewardLines: [
          isNewBest
            ? `최고 기록 갱신 (${safeScore}점) · 보상은 ${rem}라운드 뒤에 다시`
            : `연습 완료 · 보상은 ${rem}라운드 뒤에 다시`,
        ],
      },
    };
  }

  if (grade === 'C') {
    return {
      nextState: {
        ...state,
        season: {
          ...season,
          clubhouseState: baseUpdatedClubhouse,
        },
      },
      result: {
        applied: false,
        reason: 'grade_too_low',
        drillKind,
        grade,
        score: safeScore,
        previousBest,
        isNewBest,
        cooldownRemainingAfter: 0,
        rewardLines: [
          'C등급 · 보상 없음. B등급부터 보상을 받습니다.',
        ],
      },
    };
  }

  // B / A / S grade reward table (strictly bounded, zero OVR/attr/potentialCap inflation)
  const roleDelta = grade === 'S' ? 8 : grade === 'A' ? 6 : 4;
  const focusDelta = grade === 'S' ? 5 : grade === 'A' ? 4 : 3;
  const fatigueSlots = grade === 'S' || grade === 'A' ? 2 : 0;
  const allowTeamMorale = grade === 'S';

  const allSquad = [...state.starters, ...state.bench].filter(
    (p): p is Player => Boolean(p),
  );
  const squadById = new Map<string, Player>(allSquad.map((p) => [p.id, p]));
  const participantIds = (payload.participantIds ?? []).filter((id) =>
    squadById.has(id),
  );
  const participantSet = new Set(participantIds);

  const rewardLines: string[] = [];

  // 1) Role Familiarity (+4% / +6% / +8%, max 100%)
  const nextRoleFamiliarity = { ...season.roleFamiliarity };
  let roleFamiliarityGained: ClubhouseDrillRewardSummary['roleFamiliarityGained'] =
    null;
  {
    type RoleCandidate = {
      playerId: string;
      playerName: string;
      key: string;
      roleLabel: string;
      isParticipant: boolean;
      current: number;
    };
    const candidates: RoleCandidate[] = [];
    for (const r of state.playerTactics?.individualRoles ?? []) {
      const p = squadById.get(r.playerId);
      if (!p) continue;
      const key = getRoleFamiliarityKey(r.playerId, r.roleId);
      const current = Math.round(
        nextRoleFamiliarity[key] ?? ROLE_FAMILIARITY_INITIAL,
      );
      if (current < ROLE_FAMILIARITY_MAX) {
        candidates.push({
          playerId: p.id,
          playerName: p.name,
          key,
          roleLabel: PLAYER_ROLE_DEFINITIONS[r.roleId].name,
          isParticipant: participantSet.has(p.id),
          current,
        });
      }
    }
    const fp = state.playerTactics?.focalPoint;
    if (fp) {
      const p = squadById.get(fp.playerId);
      if (p) {
        const key = getFocalFamiliarityKey(fp.playerId, fp.mode);
        const current = Math.round(
          nextRoleFamiliarity[key] ?? ROLE_FAMILIARITY_INITIAL,
        );
        if (current < ROLE_FAMILIARITY_MAX) {
          candidates.push({
            playerId: p.id,
            playerName: p.name,
            key,
            roleLabel: isDefensiveFocalMode(fp.mode) ? '수비 중심축' : '공격 중심축',
            isParticipant: participantSet.has(p.id),
            current,
          });
        }
      }
    }
    candidates.sort((a, b) => {
      if (a.isParticipant !== b.isParticipant) return a.isParticipant ? -1 : 1;
      return a.current - b.current;
    });
    const picked = candidates[0];
    if (picked) {
      const after = Math.min(ROLE_FAMILIARITY_MAX, picked.current + roleDelta);
      const actualDelta = after - picked.current;
      if (actualDelta > 0) {
        nextRoleFamiliarity[picked.key] = after;
        roleFamiliarityGained = {
          playerId: picked.playerId,
          playerName: picked.playerName,
          roleLabel: picked.roleLabel,
          delta: actualDelta,
          after,
        };
        rewardLines.push(
          `${picked.playerName} (${picked.roleLabel}) 역할 호흡 +${actualDelta}% (${after}%)`,
        );
      }
    }
  }

  // 2) Focused Development Awakening Gauge (+3% / +4% / +5%, capped at 100%, skip if awakened/maxed)
  const nextAwakeningProgress = { ...season.awakeningProgressByPlayerId };
  let focusedProgressGained: ClubhouseDrillRewardSummary['focusedProgressGained'] =
    null;
  {
    const focusedIds = [...(season.focusedDevelopmentPlayerIds ?? [])];
    focusedIds.sort((a, b) => {
      const aIn = participantSet.has(a) ? 0 : 1;
      const bIn = participantSet.has(b) ? 0 : 1;
      return aIn - bIn;
    });
    for (const pid of focusedIds) {
      const p = squadById.get(pid);
      if (!p) continue;
      if (p.awakening || p.awakeningSpent || season.awakenedPlayers?.[pid]) {
        continue;
      }
      const prevProg = Math.max(
        0,
        Math.round(nextAwakeningProgress[pid] ?? 0),
      );
      if (prevProg >= PREMONITION_PROGRESS_THRESHOLD) continue;
      const after = Math.min(
        PREMONITION_PROGRESS_THRESHOLD,
        prevProg + focusDelta,
      );
      const actualDelta = after - prevProg;
      if (actualDelta > 0) {
        nextAwakeningProgress[pid] = after;
        focusedProgressGained = {
          playerId: p.id,
          playerName: p.name,
          delta: actualDelta,
          after,
        };
        rewardLines.push(
          `${p.name} 집중 육성 게이지 +${actualDelta}% (${after}%)`,
        );
        break;
      }
    }
  }

  // 3) Consecutive-Match Fatigue Relief (A & S grades, up to 2 fatigued participants)
  const nextConditions = { ...season.playerConditions };
  const fatigueRelievedPlayerNames: string[] = [];
  if (fatigueSlots > 0) {
    const pool =
      participantIds.length > 0
        ? participantIds
            .map((id) => squadById.get(id))
            .filter((p): p is Player => Boolean(p))
        : allSquad.filter(
            (p) => !isPlayerActivelyInjured(nextConditions[p.id]),
          );

    const fatigued = pool
      .map((p) => ({
        player: p,
        cond: nextConditions[p.id] ?? createDefaultCondition(),
      }))
      .filter((item) => item.cond.consecutiveMatchesPlayed > 0)
      .sort(
        (a, b) =>
          b.cond.consecutiveMatchesPlayed - a.cond.consecutiveMatchesPlayed,
      )
      .slice(0, fatigueSlots);

    for (const item of fatigued) {
      nextConditions[item.player.id] = {
        ...item.cond,
        consecutiveMatchesPlayed: Math.max(
          0,
          item.cond.consecutiveMatchesPlayed - 1,
        ),
      };
      fatigueRelievedPlayerNames.push(item.player.name);
    }
    if (fatigueRelievedPlayerNames.length > 0) {
      rewardLines.push(
        `연전 피로 1경기만큼 회복: ${fatigueRelievedPlayerNames.join(', ')}`,
      );
    }
  }

  // 4) Team Morale +1 on S grade (strict cap at +5)
  let nextManagerEvents = season.managerEvents;
  let teamMoraleDelta = 0;
  if (allowTeamMorale) {
    const prevEvents = season.managerEvents ?? createDefaultManagerEventsState();
    if (prevEvents.teamMorale < 5) {
      const nextMorale = clampMorale(prevEvents.teamMorale + 1);
      teamMoraleDelta = nextMorale - prevEvents.teamMorale;
      nextManagerEvents = {
        ...prevEvents,
        teamMorale: nextMorale,
      };
      rewardLines.push(`팀 사기 +${teamMoraleDelta} (현재 ${nextMorale > 0 ? `+${nextMorale}` : nextMorale})`);
    } else {
      rewardLines.push('팀 사기는 이미 최고(+5)');
    }
  }

  if (rewardLines.length === 0) {
    rewardLines.push('훈련 완료 · 이번에 오른 수치 없음');
  }

  const nextClubhouse: ClubhouseState = {
    ...baseUpdatedClubhouse,
    lastDrillRewardRound: currentRound,
  };

  return {
    nextState: {
      ...state,
      season: {
        ...season,
        roleFamiliarity: nextRoleFamiliarity,
        awakeningProgressByPlayerId: nextAwakeningProgress,
        playerConditions: nextConditions,
        managerEvents: nextManagerEvents,
        clubhouseState: nextClubhouse,
      },
    },
    result: {
      applied: true,
      drillKind,
      grade,
      score: safeScore,
      previousBest,
      isNewBest,
      cooldownRemainingAfter: DRILL_REWARD_COOLDOWN_ROUNDS,
      rewardLines,
      roleFamiliarityGained,
      focusedProgressGained,
      fatigueRelievedPlayerNames,
      teamMoraleDelta,
    },
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function tileToPixelCenter(
  tx: number,
  ty: number,
): { x: number; y: number } {
  return {
    x: tx * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE / 2,
    y: ty * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE - 2,
  };
}

export function pixelToTile(x: number, y: number): GridPoint {
  return {
    tx: Math.max(
      0,
      Math.min(CAMPUS_MAP_WIDTH - 1, Math.floor(x / CLUBHOUSE_TILE_SIZE)),
    ),
    ty: Math.max(
      0,
      Math.min(CAMPUS_MAP_HEIGHT - 1, Math.floor(y / CLUBHOUSE_TILE_SIZE)),
    ),
  };
}

let cachedSceneBundle: ClubhouseSceneBundle | null = null;

function createSharedZones(): Record<ClubhouseZoneId, ClubhouseZoneRect> {
  return {
    office: {
      id: 'office',
      sceneId: 'indoor',
      name: '감독실 · 전술실',
      shortName: '감독실',
      minTx: 1,
      maxTx: 20,
      minTy: 1,
      maxTy: 19,
      warpTx: 10,
      warpTy: 13,
      isOutdoor: false,
    },
    locker: {
      id: 'locker',
      sceneId: 'indoor',
      name: '라커룸 · 재활실',
      shortName: '라커룸',
      minTx: 21,
      maxTx: 38,
      minTy: 1,
      maxTy: 19,
      warpTx: 25,
      warpTy: 12,
      isOutdoor: false,
    },
    pitch: {
      id: 'pitch',
      sceneId: 'outdoor',
      name: '야외 훈련장',
      shortName: '훈련장',
      minTx: 1,
      maxTx: 21,
      minTy: 3,
      maxTy: 18,
      warpTx: 9,
      warpTy: 5,
      isOutdoor: true,
    },
    academy: {
      id: 'academy',
      sceneId: 'outdoor',
      name: '유스 아카데미 구장',
      shortName: '유스 구장',
      minTx: 22,
      maxTx: 38,
      minTy: 3,
      maxTy: 18,
      warpTx: 26,
      warpTy: 5,
      isOutdoor: true,
    },
  };
}

function buildIndoorSceneMap(
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>,
): ClubhouseMapData {
  const W = CAMPUS_MAP_WIDTH;
  const H = CAMPUS_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => 'void' as GroundTileId),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  const setTile = (
    tx: number,
    ty: number,
    tile: GroundTileId,
    solid: boolean,
  ) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    ground[ty][tx] = tile;
    collision[ty][tx] = solid;
  };

  const carpetRect = { minTx: 6, maxTx: 14, minTy: 7, maxTy: 13 };

  for (let ty = 0; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (ty === 0 || tx === 0 || tx === W - 1) {
        setTile(tx, ty, 'wall_top', true);
      } else if (ty === 1) {
        const isWin =
          tx === 7 ||
          tx === 8 ||
          tx === 15 ||
          tx === 16 ||
          tx === 33 ||
          tx === 36;
        setTile(tx, ty, isWin ? 'wall_window' : 'wall_face', true);
      } else if (ty === H - 1) {
        setTile(tx, ty, 'wall_top', true);
      } else if (tx < 20) {
        const inRug =
          tx >= carpetRect.minTx &&
          tx <= carpetRect.maxTx &&
          ty >= carpetRect.minTy &&
          ty <= carpetRect.maxTy;
        setTile(tx, ty, inRug ? 'oak_rug' : 'oak_floor', false);
      } else if (tx === 20) {
        setTile(tx, ty, 'wall_top', true);
      } else if (tx <= 31) {
        setTile(
          tx,
          ty,
          ty === 11 ? 'locker_runner' : 'locker_rubber',
          false,
        );
      } else if (tx === 32) {
        setTile(tx, ty, 'glass_partition', true);
      } else {
        setTile(tx, ty, 'medical_tile', false);
      }
    }
  }

  // Wide 5-tile stone archway Office <-> Locker Room (tx=20, ty=8..12)
  for (let ty = 8; ty <= 12; ty += 1) {
    setTile(20, ty, 'corridor_stone', false);
  }
  // Wide 5-tile open clinic entry Locker <-> Medical (tx=32, ty=8..12)
  for (let ty = 8; ty <= 12; ty += 1) {
    setTile(32, ty, 'corridor_stone', false);
  }
  // Wide south glass exit portals (ty=18..19) -> Outdoor Training Grounds
  for (const tx of [8, 9, 10, 11, 25, 26, 27, 28]) {
    setTile(tx, 18, 'wall_door', false);
    setTile(tx, 19, 'wall_door', false);
  }

  const props: PropPlacement[] = [];
  const addProp = (
    id: string,
    kind: PropPlacement['kind'],
    tx: number,
    ty: number,
    wTiles: number,
    hTiles: number,
    solid: boolean,
    zone: ClubhouseZoneId,
  ) => {
    props.push({
      id,
      kind,
      tx,
      ty,
      wTiles,
      hTiles,
      footY: (ty + hTiles) * CLUBHOUSE_TILE_SIZE,
      solid,
      zone,
    });
    if (solid) {
      for (let py = ty; py < ty + hTiles; py += 1) {
        for (let px = tx; px < tx + wTiles; px += 1) {
          if (py >= 0 && py < H && px >= 0 && px < W) {
            collision[py][px] = true;
          }
        }
      }
    }
  };

  // Office luxury furnishings
  addProp('prop_whiteboard', 'tactical_whiteboard', 2, 1, 4, 2, true, 'office');
  addProp('prop_trophy_cabinet', 'trophy_cabinet', 10, 1, 4, 2, true, 'office');
  addProp('prop_club_banner', 'club_banner', 18, 1, 1, 1, true, 'office');
  addProp('prop_bookshelf', 'bookshelf', 1, 4, 2, 2, true, 'office');
  addProp('prop_manager_desk', 'manager_desk', 8, 9, 4, 2, true, 'office');
  addProp('prop_lounge_sofa', 'lounge_sofa', 2, 14, 3, 1, true, 'office');
  addProp('prop_coffee_table', 'coffee_table', 2, 16, 2, 1, true, 'office');
  addProp('prop_office_plant_1', 'potted_plant', 1, 17, 1, 1, true, 'office');
  addProp('prop_office_plant_2', 'potted_plant', 18, 3, 1, 1, true, 'office');
  addProp('prop_office_plant_3', 'potted_plant', 18, 17, 1, 1, true, 'office');

  // Locker & Medical furnishings
  addProp('prop_locker_1', 'locker_bank', 22, 1, 3, 2, true, 'locker');
  addProp('prop_locker_2', 'locker_bank', 26, 1, 3, 2, true, 'locker');
  addProp('prop_tactics_tv', 'tactics_tv', 30, 1, 2, 2, true, 'locker');
  addProp('prop_water_cooler', 'water_cooler', 21, 3, 1, 1, true, 'locker');
  addProp('prop_locker_bench_1', 'locker_bench', 22, 8, 3, 1, true, 'locker');
  addProp('prop_locker_bench_2', 'locker_bench', 27, 8, 3, 1, true, 'locker');
  addProp('prop_first_aid', 'first_aid_cabinet', 35, 1, 1, 1, true, 'locker');
  addProp('prop_med_bed_1', 'medical_bed', 35, 4, 2, 1, true, 'locker');
  addProp('prop_ice_bath', 'ice_bath_tub', 35, 9, 2, 1, true, 'locker');
  addProp('prop_med_bed_2', 'medical_bed', 35, 14, 2, 1, true, 'locker');
  addProp('prop_med_plant', 'potted_plant', 38, 2, 1, 1, true, 'locker');

  // Keep indoor doorway openings completely clear of low-hanging overhead bars
  // so 28x36 chibi characters never clip behind corridor beams.
  const overhead: OverheadPlacement[] = [];

  const triggers: ClubhouseTrigger[] = [
    {
      id: 'trig_whiteboard',
      kind: 'whiteboard',
      sceneId: 'indoor',
      zone: 'office',
      tx: 4,
      ty: 2,
      interactTx: 4,
      interactTy: 4,
      label: '전술 화이트보드',
      subtitle: '포메이션 · 개별 역할 · 조직력 현황',
    },
    {
      id: 'trig_trophy_cabinet',
      kind: 'trophy_cabinet',
      sceneId: 'indoor',
      zone: 'office',
      tx: 12,
      ty: 2,
      interactTx: 12,
      interactTy: 4,
      label: '구단 트로피 진열장',
      subtitle: '우승 트로피 · 개인상 기록',
    },
    {
      id: 'trig_manager_desk',
      kind: 'manager_desk',
      sceneId: 'indoor',
      zone: 'office',
      tx: 10,
      ty: 10,
      interactTx: 10,
      interactTy: 12,
      label: '감독 집무실 책상',
      subtitle: '다음 경기 · 구단 현황',
    },
    {
      id: 'trig_medical_station',
      kind: 'medical_station',
      sceneId: 'indoor',
      zone: 'locker',
      tx: 35,
      ty: 4,
      interactTx: 34,
      interactTy: 6,
      label: '재활실',
      subtitle: '부상 선수와 복귀 일정',
    },
  ];

  const portals: ClubhousePortal[] = [
    {
      id: 'portal_to_pitch',
      fromScene: 'indoor',
      toScene: 'outdoor',
      minTx: 8,
      maxTx: 11,
      minTy: 18,
      maxTy: 19,
      centerTx: 9.5,
      centerTy: 18.2,
      destTx: 9,
      destTy: 5,
      destDir: 'down',
      label: '야외 훈련장',
      arrow: 'down',
    },
    {
      id: 'portal_to_academy',
      fromScene: 'indoor',
      toScene: 'outdoor',
      minTx: 25,
      maxTx: 28,
      minTy: 18,
      maxTy: 19,
      centerTx: 26.5,
      centerTy: 18.2,
      destTx: 26,
      destTy: 5,
      destDir: 'down',
      label: '유스 구장',
      arrow: 'down',
    },
  ];

  const npcSlots: ClubhouseMapData['npcSlots'] = {
    medical: [
      { id: 'med_bed_1', sceneId: 'indoor', zone: 'locker', tx: 35, ty: 4, dir: 'down', routine: 'medical_rest' },
      { id: 'med_bed_2', sceneId: 'indoor', zone: 'locker', tx: 35, ty: 14, dir: 'down', routine: 'medical_rest' },
      { id: 'med_chair_3', sceneId: 'indoor', zone: 'locker', tx: 34, ty: 16, dir: 'left', routine: 'bench_sit' },
    ],
    locker: [
      { id: 'lock_bench_1', sceneId: 'indoor', zone: 'locker', tx: 23, ty: 9, dir: 'down', routine: 'bench_sit' },
      { id: 'lock_bench_2', sceneId: 'indoor', zone: 'locker', tx: 28, ty: 9, dir: 'down', routine: 'bench_sit' },
      {
        id: 'lock_wander_1',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 22,
        ty: 5,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 21, maxTx: 25, minTy: 4, maxTy: 6 },
      },
      {
        id: 'lock_wander_2',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 28,
        ty: 5,
        dir: 'down',
        routine: 'locker_wander',
        patrolBounds: { minTx: 26, maxTx: 30, minTy: 4, maxTy: 6 },
      },
      {
        id: 'lock_wander_3',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 23,
        ty: 14,
        dir: 'right',
        routine: 'locker_wander',
        patrolBounds: { minTx: 21, maxTx: 25, minTy: 13, maxTy: 15 },
      },
      {
        id: 'lock_wander_4',
        sceneId: 'indoor',
        zone: 'locker',
        tx: 29,
        ty: 14,
        dir: 'left',
        routine: 'locker_wander',
        patrolBounds: { minTx: 27, maxTx: 31, minTy: 13, maxTy: 15 },
      },
    ],
    pitch: [],
    academy: [],
  };

  return {
    sceneId: 'indoor',
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 10, ty: 13 },
    zones,
    portals,
    carpetRect,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
    npcSlots,
  };
}

function buildOutdoorSceneMap(
  zones: Record<ClubhouseZoneId, ClubhouseZoneRect>,
): ClubhouseMapData {
  const W = CAMPUS_MAP_WIDTH;
  const H = CAMPUS_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => 'void' as GroundTileId),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  const setTile = (
    tx: number,
    ty: number,
    tile: GroundTileId,
    solid: boolean,
  ) => {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    ground[ty][tx] = tile;
    collision[ty][tx] = solid;
  };

  // 1) North clubhouse south facade (ty 0..3)
  for (let ty = 0; ty <= 3; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (ty <= 1) {
        setTile(tx, ty, 'exterior_roof', true);
      } else if (ty === 2) {
        const isWin =
          tx === 4 ||
          tx === 5 ||
          tx === 14 ||
          tx === 15 ||
          tx === 21 ||
          tx === 22 ||
          tx === 32 ||
          tx === 33;
        setTile(tx, ty, isWin ? 'exterior_window' : 'exterior_wall', true);
      } else {
        const isDoor =
          (tx >= 8 && tx <= 11) || (tx >= 25 && tx <= 28);
        setTile(tx, ty, isDoor ? 'exterior_door' : 'exterior_wall', !isDoor);
      }
    }
  }

  // 2) Outdoor training pitches & stone promenade (ty 4..19)
  for (let ty = 4; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (tx === 0 || tx === W - 1 || ty === H - 1) {
        setTile(
          tx,
          ty,
          ty === H - 1 && tx > 2 && tx < W - 3 && tx % 3 !== 0
            ? 'fence_h'
            : 'hedge',
          true,
        );
        continue;
      }
      if (ty === 4 || tx === 21) {
        setTile(tx, ty, 'gravel_path', false);
        continue;
      }
      if (tx <= 20) {
        const light = Math.floor(tx / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'grass_light' : 'grass_dark';
        if (tx === 3 && ty === 6) tile = 'grass_goal_tl';
        else if (tx === 18 && ty === 6) tile = 'grass_goal_tr';
        else if (tx === 3 && ty === 17) tile = 'grass_goal_bl';
        else if (tx === 18 && ty === 17) tile = 'grass_goal_br';
        else if (tx === 10 && ty === 6) tile = 'grass_line_t_top';
        else if (tx === 10 && ty === 17) tile = 'grass_line_t_bottom';
        else if ((ty === 6 || ty === 17) && tx > 3 && tx < 18)
          tile = 'grass_line_h';
        else if ((tx === 3 || tx === 18) && ty > 6 && ty < 17)
          tile = tx === 3 ? 'grass_goal_v_l' : 'grass_goal_v_r';
        else if (tx === 10 && ty > 6 && ty < 17)
          tile = ty === 11 ? 'grass_spot' : 'grass_line_v';
        setTile(tx, ty, tile, false);
      } else {
        const light = Math.floor((tx - 22) / 2) % 2 === 0;
        let tile: GroundTileId = light ? 'academy_light' : 'academy_dark';
        if (tx === 23 && ty === 7) tile = 'grass_line_tl';
        else if (tx === 36 && ty === 7) tile = 'grass_goal_tr';
        else if (tx === 23 && ty === 17) tile = 'grass_line_bl';
        else if (tx === 36 && ty === 17) tile = 'grass_goal_br';
        else if ((ty === 7 || ty === 17) && tx > 23 && tx < 36)
          tile = 'grass_line_h';
        else if ((tx === 23 || tx === 36) && ty > 7 && ty < 17)
          tile = tx === 23 ? 'grass_line_v' : 'grass_goal_v_r';
        setTile(tx, ty, tile, false);
      }
    }
  }

  const props: PropPlacement[] = [];
  const addProp = (
    id: string,
    kind: PropPlacement['kind'],
    tx: number,
    ty: number,
    wTiles: number,
    hTiles: number,
    solid: boolean,
    zone: ClubhouseZoneId,
  ) => {
    props.push({
      id,
      kind,
      tx,
      ty,
      wTiles,
      hTiles,
      footY: (ty + hTiles) * CLUBHOUSE_TILE_SIZE,
      solid,
      zone,
    });
    if (solid) {
      for (let py = ty; py < ty + hTiles; py += 1) {
        for (let px = tx; px < tx + wTiles; px += 1) {
          if (py >= 0 && py < H && px >= 0 && px < W) {
            collision[py][px] = true;
          }
        }
      }
    }
  };

  // Courtyard & floodlight masts
  addProp('prop_flood_1', 'floodlight_base', 1, 4, 1, 1, true, 'pitch');
  addProp('prop_flood_2', 'floodlight_base', 20, 4, 1, 1, true, 'pitch');
  addProp('prop_flood_3', 'floodlight_base', 38, 4, 1, 1, true, 'academy');
  addProp('prop_bench_ext_1', 'outdoor_bench', 14, 4, 2, 1, true, 'pitch');
  addProp('prop_bench_ext_2', 'outdoor_bench', 31, 4, 2, 1, true, 'academy');
  addProp('prop_tree_1', 'tree_trunk', 21, 5, 1, 1, true, 'academy');
  addProp('prop_tree_2', 'tree_trunk', 21, 17, 1, 1, true, 'academy');

  // Main Training Pitch props
  addProp('prop_ball_rack_main', 'ball_rack', 3, 5, 1, 1, true, 'pitch');
  addProp('prop_training_cones', 'training_cones', 7, 7, 2, 1, true, 'pitch');
  addProp('prop_mannequin_1', 'training_mannequin', 15, 7, 1, 1, true, 'pitch');
  addProp('prop_goal_main_l', 'mini_goal_left', 2, 10, 1, 3, true, 'pitch');
  addProp('prop_goal_main_r', 'mini_goal_right', 19, 10, 1, 3, true, 'pitch');

  // Youth Academy Pitch props (keep tx 25..28 entrance below locker door completely open!)
  addProp('prop_scout_desk', 'scout_desk', 23, 5, 2, 2, true, 'academy');
  addProp('prop_notice_board', 'notice_board', 29, 5, 2, 1, true, 'academy');
  addProp('prop_ball_rack_youth', 'ball_rack', 31, 5, 1, 1, true, 'academy');
  addProp('prop_cones_youth', 'training_cones', 33, 7, 2, 1, true, 'academy');
  addProp('prop_goal_youth_r', 'mini_goal_right', 37, 10, 1, 3, true, 'academy');

  const overhead: OverheadPlacement[] = [
    { id: 'ov_flood_1', kind: 'floodlight_head', tx: 1, ty: 2, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_2', kind: 'floodlight_head', tx: 20, ty: 2, wTiles: 1, hTiles: 1, zone: 'pitch' },
    { id: 'ov_flood_3', kind: 'floodlight_head', tx: 38, ty: 2, wTiles: 1, hTiles: 1, zone: 'academy' },
    { id: 'ov_tree_1', kind: 'tree_canopy', tx: 20, ty: 3, wTiles: 2, hTiles: 2, zone: 'academy' },
    { id: 'ov_tree_2', kind: 'tree_canopy', tx: 20, ty: 15, wTiles: 2, hTiles: 2, zone: 'academy' },
  ];

  const triggers: ClubhouseTrigger[] = [
    {
      id: 'trig_training_cones',
      kind: 'training_cones',
      sceneId: 'outdoor',
      zone: 'pitch',
      tx: 7,
      ty: 7,
      interactTx: 8,
      interactTy: 8,
      label: '훈련장 콘',
      subtitle: '20초 훈련 · 집중 육성 · 역할 훈련',
    },
    {
      id: 'trig_scout_desk',
      kind: 'scout_desk',
      sceneId: 'outdoor',
      zone: 'academy',
      tx: 23,
      ty: 6,
      interactTx: 24,
      interactTy: 8,
      label: '유스 스카우트 책상',
      subtitle: '성골 유스 리포트 · 육성 현황',
    },
  ];

  const portals: ClubhousePortal[] = [
    {
      id: 'portal_to_office',
      fromScene: 'outdoor',
      toScene: 'indoor',
      minTx: 8,
      maxTx: 11,
      minTy: 3,
      maxTy: 3,
      centerTx: 9.5,
      centerTy: 3.3,
      destTx: 9,
      destTy: 16,
      destDir: 'up',
      label: '본관 감독실',
      arrow: 'up',
    },
    {
      id: 'portal_to_locker',
      fromScene: 'outdoor',
      toScene: 'indoor',
      minTx: 25,
      maxTx: 28,
      minTy: 3,
      maxTy: 3,
      centerTx: 26.5,
      centerTy: 3.3,
      destTx: 26,
      destTy: 16,
      destDir: 'up',
      label: '본관 라커룸',
      arrow: 'up',
    },
  ];

  const npcSlots: ClubhouseMapData['npcSlots'] = {
    medical: [],
    locker: [],
    pitch: [
      {
        id: 'pitch_pass_a1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 6,
        ty: 11,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a2',
      },
      {
        id: 'pitch_pass_a2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 14,
        ty: 11,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_a1',
      },
      {
        id: 'pitch_pass_b1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 7,
        ty: 15,
        dir: 'right',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b2',
      },
      {
        id: 'pitch_pass_b2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 15,
        ty: 15,
        dir: 'left',
        routine: 'pitch_pass',
        partnerSlotId: 'pitch_pass_b1',
      },
      {
        id: 'pitch_drib_1',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 15,
        ty: 9,
        dir: 'down',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 13, maxTx: 17, minTy: 8, maxTy: 10 },
      },
      {
        id: 'pitch_drib_2',
        sceneId: 'outdoor',
        zone: 'pitch',
        tx: 5,
        ty: 14,
        dir: 'up',
        routine: 'pitch_dribble',
        patrolBounds: { minTx: 4, maxTx: 7, minTy: 13, maxTy: 16 },
      },
    ],
    academy: [
      {
        id: 'acad_pass_1',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 26,
        ty: 11,
        dir: 'right',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_2',
      },
      {
        id: 'acad_pass_2',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 33,
        ty: 11,
        dir: 'left',
        routine: 'academy_drill',
        partnerSlotId: 'acad_pass_1',
      },
      {
        id: 'acad_drib_3',
        sceneId: 'outdoor',
        zone: 'academy',
        tx: 29,
        ty: 15,
        dir: 'up',
        routine: 'academy_drill',
        patrolBounds: { minTx: 25, maxTx: 34, minTy: 14, maxTy: 16 },
      },
    ],
  };

  return {
    sceneId: 'outdoor',
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 9, ty: 5 },
    zones,
    portals,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
    npcSlots,
  };
}

export function buildClubhouseSceneBundle(): ClubhouseSceneBundle {
  if (cachedSceneBundle) return cachedSceneBundle;
  const zones = createSharedZones();
  cachedSceneBundle = {
    indoor: buildIndoorSceneMap(zones),
    outdoor: buildOutdoorSceneMap(zones),
    zones,
  };
  return cachedSceneBundle;
}

/** Convenience accessor returning the default Indoor scene map */
export function buildClubhouseCampusMap(
  sceneId: ClubhouseSceneId = 'indoor',
): ClubhouseMapData {
  const bundle = buildClubhouseSceneBundle();
  return sceneId === 'outdoor' ? bundle.outdoor : bundle.indoor;
}

/** Where the door of each room leads: the same place as the sign over it. */
export const CLUBHOUSE_ZONE_DOORS: Record<ClubhouseZoneId, { to: ClubhouseZoneId; label: string }> = {
  office: { to: 'pitch', label: '야외 훈련장으로' },
  locker: { to: 'academy', label: '유스 구장으로' },
  pitch: { to: 'office', label: '본관 감독실로' },
  academy: { to: 'locker', label: '본관 라커룸으로' },
};

export function getZoneAtTile(
  map: ClubhouseMapData,
  tx: number,
  ty: number,
): ClubhouseZoneId {
  for (const id of ['office', 'locker', 'pitch', 'academy'] as const) {
    const z = map.zones[id];
    if (
      z.sceneId === map.sceneId &&
      tx >= z.minTx &&
      tx <= z.maxTx &&
      ty >= z.minTy &&
      ty <= z.maxTy
    ) {
      return id;
    }
  }
  if (map.sceneId === 'indoor') {
    return tx <= 20 ? 'office' : 'locker';
  }
  return tx <= 21 ? 'pitch' : 'academy';
}

type WalkableGridMap = {
  width: number;
  height: number;
  layers: { collision: boolean[][] };
};

export function isTileWalkable(
  map: WalkableGridMap,
  tx: number,
  ty: number,
): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return !map.layers.collision[ty][tx];
}

export function findNearestWalkableTile(
  map: WalkableGridMap,
  target: GridPoint,
  from?: GridPoint,
): GridPoint | null {
  if (isTileWalkable(map, target.tx, target.ty)) return target;
  const dirs = [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ];
  for (let radius = 1; radius <= 4; radius += 1) {
    let best: GridPoint | null = null;
    let bestScore = Infinity;
    for (const [dx, dy] of dirs) {
      const nx = target.tx + dx * radius;
      const ny = target.ty + dy * radius;
      if (!isTileWalkable(map, nx, ny)) continue;
      const distFrom = from
        ? Math.abs(nx - from.tx) + Math.abs(ny - from.ty)
        : 0;
      const score = distFrom + (dy > 0 ? -0.2 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { tx: nx, ty: ny };
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * 4-directional A* Grid Pathfinding with Manhattan heuristic & straight-line tie-breaking.
 */
export function findGridPath(
  map: WalkableGridMap,
  start: GridPoint,
  goal: GridPoint,
): GridPoint[] {
  const startPoint = isTileWalkable(map, start.tx, start.ty)
    ? start
    : findNearestWalkableTile(map, start);
  const goalPoint = isTileWalkable(map, goal.tx, goal.ty)
    ? goal
    : findNearestWalkableTile(map, goal, start);

  if (!startPoint || !goalPoint) return [];
  if (startPoint.tx === goalPoint.tx && startPoint.ty === goalPoint.ty) {
    return [goalPoint];
  }

  const keyOf = (tx: number, ty: number) => ty * map.width + tx;
  const startKey = keyOf(startPoint.tx, startPoint.ty);
  const goalKey = keyOf(goalPoint.tx, goalPoint.ty);

  const gScore = new Map<number, number>();
  const fScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const openSet = new Set<number>([startKey]);

  const heuristic = (tx: number, ty: number) =>
    Math.abs(tx - goalPoint.tx) + Math.abs(ty - goalPoint.ty);

  gScore.set(startKey, 0);
  fScore.set(startKey, heuristic(startPoint.tx, startPoint.ty));

  const neighbors: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  while (openSet.size > 0) {
    let current = -1;
    let lowestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = k;
      }
    }
    if (current === -1) break;
    if (current === goalKey) {
      const path: GridPoint[] = [];
      let cur: number | undefined = current;
      while (cur !== undefined && cur !== startKey) {
        path.push({ tx: cur % map.width, ty: Math.floor(cur / map.width) });
        cur = cameFrom.get(cur);
      }
      path.reverse();
      return path;
    }

    openSet.delete(current);
    closed.add(current);

    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    const curG = gScore.get(current) ?? 0;

    for (const [dx, dy] of neighbors) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isTileWalkable(map, nx, ny)) continue;
      const nk = keyOf(nx, ny);
      if (closed.has(nk)) continue;

      const tentativeG = curG + 1;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + heuristic(nx, ny) * 1.001);
        openSet.add(nk);
      }
    }
  }

  return [];
}

// ── Tier-Honest & Progress-Honest NPC Dialogue Baseline Metadata ──────────────
// Full dynamic branching conversations are generated on-demand in
// `src/engine/clubhouseDialogueEngine.ts` so every interaction feels fresh.

function getTopStrengthMeta(player: Player): {
  label: string;
  value: number;
} {
  const attrs = getPlayerAttributes(player);
  if (player.position === 'GK' && attrs.gk) {
    const gkEntries = [
      { label: '반사신경', val: attrs.gk.ref },
      { label: '다이빙', val: attrs.gk.div },
      { label: '위치선정', val: attrs.gk.pos },
      { label: '핸들링', val: attrs.gk.han },
      { label: '후방 킥', val: attrs.gk.kic },
    ].sort((a, b) => b.val - a.val);
    return { label: `${gkEntries[0].label} ${gkEntries[0].val}`, value: gkEntries[0].val };
  }

  const outfield = [
    { label: '슈팅', val: attrs.sho },
    { label: '패스', val: attrs.pas },
    { label: '크로스', val: attrs.cro },
    { label: '드리블', val: attrs.dri },
    { label: '공중볼', val: attrs.aer },
    { label: '수비·태클', val: attrs.def },
    { label: '스피드', val: attrs.pac },
    { label: '피지컬', val: attrs.phy },
  ].sort((a, b) => b.val - a.val);
  return { label: `${outfield[0].label} ${outfield[0].val}`, value: outfield[0].val };
}

export function generateNpcDialogueForPlayer(params: {
  player: Player;
  state: GameState;
  roleTag: ClubhouseNpcRoleTag;
  assignedRoleLabel?: string;
  assignedRoleFamiliarity?: number;
  hasExclamation: boolean;
  isAcademyYouth: boolean;
  morale: number;
  injuryLabel?: string;
  injuryMatchesRemaining?: number;
  consecutiveBenchMatches: number;
  appearances: number;
  goals: number;
  assists: number;
}): ClubhouseNpcDialogue {
  const {
    player,
    state,
    roleTag,
    assignedRoleLabel,
    assignedRoleFamiliarity,
    hasExclamation,
    isAcademyYouth,
    morale,
    injuryLabel,
    injuryMatchesRemaining,
    consecutiveBenchMatches,
    appearances,
    goals,
    assists,
  } = params;

  const currentRound = getClubhouseEffectiveRound(state);
  const rewardPreview = isAcademyYouth
    ? '오르는 수치 없음'
    : morale < 5
      ? '사기 +1'
      : (state.season?.playerConditions?.[player.id]?.consecutiveMatchesPlayed ?? 0) > 0
        ? '연전 피로 1경기만큼 회복'
        : '사기 이미 최고';

  const strength = getTopStrengthMeta(player);
  const mainPos = player.mainPositions[0] ?? player.position;

  if (roleTag === 'injured') {
    const rem = Math.max(1, injuryMatchesRemaining ?? 1);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `재활 중 (${rem}경기 남음)`,
      headline: `${player.name} · 재활실`,
      lines: [
        `감독님, ${injuryLabel ?? '부상'} 재활은 일정대로 가고 있습니다.`,
        `${rem}경기만 더 쉬면 됩니다. ${mainPos} 자리 비워 두시면 금방 돌아가겠습니다.`,
      ],
      encouragedReply:
        '재활실까지 와 주실 줄은 몰랐습니다. 서두르지 않고 다 나아서 돌아가겠습니다.',
      rewardPreview,
    };
  }

  if (isAcademyYouth) {
    const report = getYouthScoutReport(player);
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `성골 유스 · ${report.tierLabel}`,
      headline: `${player.name} · 유스 아카데미`,
      lines: [
        `감독님, 안녕하세요! 요즘은 ${mainPos} 기본기랑 ${strength.label} 훈련을 매일 하고 있습니다.`,
        '아직 모자란 게 많아요. 선배들 뛰는 걸 보면서 배우고 있습니다.',
      ],
      encouragedReply:
        '유스 구장까지 와 주셔서 감사합니다! 오늘은 한 세트 더 하고 가겠습니다.',
      rewardPreview,
    };
  }

  if (roleTag === 'potm') {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: '이달의 선수',
      headline: `${player.name} · ${mainPos}`,
      lines: [
        '이달의 선수를 받고 나니 공을 잡을 때 마음이 편합니다.',
        appearances > 0 && goals + assists > 0
          ? `지금 ${goals}골 ${assists}도움인데, 여기서 멈추고 싶지 않습니다.`
          : '이 흐름을 다음 경기까지 끌고 가고 싶습니다.',
      ],
      encouragedReply:
        '감독님이 믿고 써 주신 덕분입니다. 들뜨지 않고 다음 경기 준비하겠습니다.',
      rewardPreview,
    };
  }

  if (roleTag === 'focused' || roleTag === 'role_assigned') {
    const fam = Math.round(assignedRoleFamiliarity ?? ROLE_FAMILIARITY_INITIAL);
    const devProg = player.roleDev?.progress ?? 0;
    const hasRealGrowth = currentRound >= 3 && devProg >= 1.4;
    const roleText = assignedRoleLabel
      ? fam >= 75
        ? `'${assignedRoleLabel}' 역할은 이제 몸에 익었습니다(호흡 ${fam}%). 어디에 서야 할지 고민이 줄었어요.`
        : `'${assignedRoleLabel}' 역할은 아직 익히는 중입니다(호흡 ${fam}%). 움직임부터 하나씩 맞춰 보고 있어요.`
      : hasRealGrowth
        ? `따로 훈련한 보람이 있습니다. ${mainPos} 자리에서 판단이 조금 빨라졌어요.`
        : `집중 육성에 뽑아 주셔서 감사합니다. ${mainPos} 기본기랑 ${strength.label}부터 해 보겠습니다.`;
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag:
        roleTag === 'focused'
          ? '집중 육성 중'
          : `전술 역할 · ${assignedRoleLabel ?? '핵심'}`,
      headline: `${player.name} · 야외 훈련장`,
      lines: [
        roleText,
        hasRealGrowth
          ? '서두르지 않고 하나씩 늘려 가겠습니다.'
          : '아직 배우는 중이라 훈련장에 제일 먼저 나오고 있습니다.',
      ],
      encouragedReply:
        '짚어 주신 대로 해 보겠습니다. 뭘 고쳐야 할지 이제 알겠어요.',
      rewardPreview,
    };
  }

  if (consecutiveBenchMatches >= 2) {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: `최근 ${consecutiveBenchMatches}경기 벤치 대기`,
      headline: `${player.name} · 라커룸`,
      lines: [
        `${consecutiveBenchMatches}경기째 벤치에서 보고 있습니다. 솔직히 뛰고 싶습니다.`,
        '몸은 만들어 뒀으니 언제든 불러 주세요.',
      ],
      encouragedReply:
        '잊지 않고 계셨군요. 기회 주시면 후회 없이 뛰겠습니다.',
      rewardPreview,
    };
  }

  if (morale <= -1) {
    return {
      npcId: `npc_${player.id}`,
      playerId: player.id,
      hasExclamation,
      moodTag: '사기가 낮음 · 면담 필요',
      headline: `${player.name} · 라커룸`,
      lines: [
        '요즘 제 플레이가 마음에 안 들어서 좀 답답했습니다.',
        '기본기부터 다시 해 보려고요.',
      ],
      encouragedReply:
        '먼저 말 걸어 주셔서 마음이 좀 가벼워졌습니다. 다음 경기는 다를 겁니다.',
      rewardPreview,
    };
  }

  return {
    npcId: `npc_${player.id}`,
    playerId: player.id,
    hasExclamation,
    moodTag: morale >= 2 ? '사기 좋음' : `${mainPos} 컨디션 양호`,
    headline: `${player.name} · ${mainPos}`,
    lines: [
      `감독님, 오늘 훈련 분위기 괜찮았습니다. ${mainPos} 자리는 걱정 안 하셔도 됩니다.`,
      '몸도 나쁘지 않아요. 다음 경기만 보고 있습니다.',
    ],
    encouragedReply:
      '감사합니다, 감독님. 남은 훈련도 잘 마치겠습니다.',
    rewardPreview,
  };
}

/**
 * Dynamically maps the user's ACTUAL squad across BOTH linked scenes (`indoor` & `outdoor`)
 * with 0 duplicate player IDs and rich real-data dialogues.
 */
export function buildCampusNpcsFromGameState(
  state: GameState,
  bundle: ClubhouseSceneBundle = buildClubhouseSceneBundle(),
): ClubhouseNpcEntity[] {
  const season = state.season;
  const condMap = season?.playerConditions ?? {};
  const focusedSet = new Set(season?.focusedDevelopmentPlayerIds ?? []);
  const roleByPlayerId = new Map<
    string,
    NonNullable<typeof state.playerTactics>['individualRoles'][number]
  >();
  for (const r of state.playerTactics?.individualRoles ?? []) {
    roleByPlayerId.set(r.playerId, r);
  }
  const focalId = state.playerTactics?.focalPoint?.playerId ?? null;
  const potmSet = new Set(
    (season?.monthlyAwards?.activeHotStreaks ?? [])
      .filter((s) => s.matchesRemaining > 0)
      .map((s) => s.playerId),
  );
  const allStats = season?.allPlayerStats ?? {};
  const cupStats = season?.cupPlayerStats ?? {};
  const uclStats = season?.uclPlayerStats ?? {};
  const currentRound = getClubhouseEffectiveRound(state);

  const starters = state.starters.filter((p): p is Player => Boolean(p));
  const bench = state.bench.filter((p): p is Player => Boolean(p));
  const fullSquad: Player[] = [];
  const seenSquadIds = new Set<string>();
  for (const p of [...starters, ...bench]) {
    if (!seenSquadIds.has(p.id)) {
      seenSquadIds.add(p.id);
      fullSquad.push(p);
    }
  }
  const starterIdSet = new Set(starters.map((p) => p.id));

  const placedIds = new Set<string>();
  const entities: ClubhouseNpcEntity[] = [];

  const getCombinedStats = (playerId: string) => {
    const a = allStats[playerId];
    const b = cupStats[playerId];
    const c = uclStats[playerId];
    const appearances =
      (a?.appearances ?? 0) + (b?.appearances ?? 0) + (c?.appearances ?? 0);
    const goals = (a?.goals ?? 0) + (b?.goals ?? 0) + (c?.goals ?? 0);
    const assists = (a?.assists ?? 0) + (b?.assists ?? 0) + (c?.assists ?? 0);
    return { appearances, goals, assists };
  };

  const createEntity = (
    player: Player,
    slot: NpcSlotSpec,
    roleTag: ClubhouseNpcRoleTag,
    isAcademyYouth: boolean,
  ): ClubhouseNpcEntity => {
    const cond = condMap[player.id] ?? createDefaultCondition();
    const roleAssign = roleByPlayerId.get(player.id);
    const roleDef = roleAssign
      ? PLAYER_ROLE_DEFINITIONS[roleAssign.roleId]
      : undefined;
    const roleFamKey = roleAssign
      ? getRoleFamiliarityKey(player.id, roleAssign.roleId)
      : null;
    const roleFam =
      roleFamKey && season?.roleFamiliarity?.[roleFamKey] !== undefined
        ? season.roleFamiliarity[roleFamKey]
        : ROLE_FAMILIARITY_INITIAL;
    const stats = getCombinedStats(player.id);

    const isInjured = !isAcademyYouth && isPlayerActivelyInjured(cond);
    const isFocused = !isAcademyYouth && focusedSet.has(player.id);
    const isPotm = !isAcademyYouth && potmSet.has(player.id);

    const pos =
      slot.routine === 'medical_rest'
        ? {
            x: slot.tx * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE,
            y: slot.ty * CLUBHOUSE_TILE_SIZE + CLUBHOUSE_TILE_SIZE - 1,
          }
        : tileToPixelCenter(slot.tx, slot.ty);

    const badgeIcon: ClubhouseNpcBadgeIcon = isInjured
      ? 'injured'
      : isFocused
        ? 'focus'
        : isPotm || roleTag === 'star'
          ? 'star'
          : null;

    const dialogue = generateNpcDialogueForPlayer({
      player,
      state,
      roleTag,
      assignedRoleLabel: roleDef?.name,
      assignedRoleFamiliarity: roleFam,
      hasExclamation: false,
      isAcademyYouth,
      morale: cond.morale,
      injuryLabel: cond.injury?.name,
      injuryMatchesRemaining: cond.injury?.matchesRemaining,
      consecutiveBenchMatches: cond.consecutiveBenchMatches,
      appearances: stats.appearances,
      goals: stats.goals,
      assists: stats.assists,
    });

    return {
      id: `npc_${player.id}`,
      player,
      sceneId: slot.sceneId,
      zone: slot.zone,
      slotId: slot.id,
      x: pos.x,
      y: pos.y,
      homeX: pos.x,
      homeY: pos.y,
      targetX: pos.x,
      targetY: pos.y,
      dir: slot.dir,
      animPhase: (hashStr(player.id) % 100) * 0.06,
      waitTimer: 1.0 + (hashStr(player.id) % 25) * 0.1,
      routine: slot.routine,
      patrolBounds: slot.patrolBounds,
      roleTag,
      assignedRoleId: roleAssign?.roleId,
      assignedRoleLabel: roleDef?.shortName,
      badgeIcon,
      hasExclamation: false,
      isAcademyYouth,
      isInjured,
      isFocused,
      isPotm,
      morale: cond.morale,
      injuryLabel: cond.injury?.name,
      injuryMatchesRemaining: cond.injury?.matchesRemaining,
      visualSeed: hashStr(player.id),
      dialogue,
      heartFxTimer: 0,
    };
  };

  // 1) Injured -> Indoor Medical Beds
  const injuredPlayers = fullSquad.filter((p) =>
    isPlayerActivelyInjured(condMap[p.id]),
  );
  const medicalSlots = bundle.indoor.npcSlots.medical;
  for (let i = 0; i < injuredPlayers.length && i < medicalSlots.length; i += 1) {
    const p = injuredPlayers[i];
    if (placedIds.has(p.id)) continue;
    placedIds.add(p.id);
    entities.push(createEntity(p, medicalSlots[i], 'injured', false));
  }

  // 2) Focused / Role-assigned / Active Starters -> Outdoor Training Pitch
  const healthySquad = fullSquad.filter((p) => !placedIds.has(p.id));
  const pitchPriority: { player: Player; tag: ClubhouseNpcRoleTag }[] = [];
  for (const p of healthySquad) {
    if (focusedSet.has(p.id)) {
      pitchPriority.push({ player: p, tag: 'focused' });
    }
  }
  for (const p of healthySquad) {
    if (pitchPriority.some((e) => e.player.id === p.id)) continue;
    if (roleByPlayerId.has(p.id) || p.id === focalId) {
      pitchPriority.push({
        player: p,
        tag: potmSet.has(p.id) ? 'potm' : 'role_assigned',
      });
    }
  }
  const remainingHealthyForPitch = healthySquad
    .filter((p) => !pitchPriority.some((e) => e.player.id === p.id))
    .sort((a, b) => {
      const aStarter = starterIdSet.has(a.id) ? 1 : 0;
      const bStarter = starterIdSet.has(b.id) ? 1 : 0;
      if (aStarter !== bStarter) return bStarter - aStarter;
      return b.ovr - a.ovr;
    });
  for (const p of remainingHealthyForPitch) {
    if (pitchPriority.length >= 4) break;
    pitchPriority.push({
      player: p,
      tag: potmSet.has(p.id) ? 'potm' : p.ovr >= 88 ? 'star' : 'starter',
    });
  }

  const pitchSlots = bundle.outdoor.npcSlots.pitch;
  for (let i = 0; i < pitchPriority.length && i < pitchSlots.length; i += 1) {
    const entry = pitchPriority[i];
    if (placedIds.has(entry.player.id)) continue;
    placedIds.add(entry.player.id);
    entities.push(createEntity(entry.player, pitchSlots[i], entry.tag, false));
  }

  // 3) Locker room (Indoor): 4~6 remaining starters & rotation bench players
  const lockerCandidates = fullSquad
    .filter((p) => !placedIds.has(p.id))
    .sort((a, b) => {
      const aBench = condMap[a.id]?.consecutiveBenchMatches ?? 0;
      const bBench = condMap[b.id]?.consecutiveBenchMatches ?? 0;
      if (bBench !== aBench) return bBench - aBench;
      return b.ovr - a.ovr;
    });
  const lockerSlots = bundle.indoor.npcSlots.locker;
  const lockerCount = Math.min(
    lockerSlots.length,
    Math.max(4, Math.min(6, lockerCandidates.length)),
  );
  for (let i = 0; i < lockerCount && i < lockerCandidates.length; i += 1) {
    const p = lockerCandidates[i];
    if (placedIds.has(p.id)) continue;
    placedIds.add(p.id);
    const tag: ClubhouseNpcRoleTag = potmSet.has(p.id)
      ? 'potm'
      : starterIdSet.has(p.id)
        ? p.ovr >= 88
          ? 'star'
          : 'starter'
        : 'bench';
    entities.push(createEntity(p, lockerSlots[i], tag, false));
  }

  // 4) Youth Academy (Outdoor): actual season.academyYouth prospects
  const academyList = (season?.academyYouth ?? []).filter(
    (y): y is Player => Boolean(y && !placedIds.has(y.id)),
  );
  const academySlots = bundle.outdoor.npcSlots.academy;
  for (let i = 0; i < academyList.length && i < academySlots.length; i += 1) {
    const y = academyList[i];
    placedIds.add(y.id);
    entities.push(createEntity(y, academySlots[i], 'academy', true));
  }

  // Link passing partners
  const slotToNpc = new Map<string, ClubhouseNpcEntity>();
  for (const npc of entities) {
    slotToNpc.set(npc.slotId, npc);
  }
  const allSlots = [
    ...medicalSlots,
    ...lockerSlots,
    ...pitchSlots,
    ...academySlots,
  ];
  for (const s of allSlots) {
    if (!s.partnerSlotId) continue;
    const a = slotToNpc.get(s.id);
    const b = slotToNpc.get(s.partnerSlotId);
    if (a && b) {
      a.partnerNpcId = b.id;
    }
  }

  assignRoundExclamationBubbles(entities, currentRound, condMap);
  return entities;
}

function assignRoundExclamationBubbles(
  entities: ClubhouseNpcEntity[],
  currentRound: number,
  condMap: NonNullable<NonNullable<GameState['season']>['playerConditions']>,
): void {
  if (entities.length === 0) return;

  const scored = entities.map((npc) => {
    const cond = condMap[npc.player.id];
    let priority = 0;
    if (npc.isInjured) priority += 55;
    if (npc.isPotm) priority += 50;
    if (npc.isFocused || npc.assignedRoleId) priority += 42;
    if ((cond?.morale ?? 0) <= -1) priority += 40;
    if ((cond?.consecutiveBenchMatches ?? 0) >= 2) priority += 36;
    if (npc.isAcademyYouth) priority += 24;
    const roundTie = hashStr(`${npc.player.id}:r${currentRound}`) % 29;
    return { npc, score: priority + roundTie };
  });

  scored.sort((a, b) => b.score - a.score);
  const targetCount = Math.min(3, Math.max(2, Math.min(entities.length, 3)));
  for (let i = 0; i < targetCount && i < scored.length; i += 1) {
    const chosen = scored[i].npc;
    chosen.hasExclamation = true;
    chosen.dialogue.hasExclamation = true;
    if (!chosen.isInjured) {
      chosen.badgeIcon = 'talk';
    }
  }
}

export function determineCampusAtmosphere(state: GameState): {
  timeOfDay: ClubhouseTimeOfDay;
  weather: ClubhouseWeather;
} {
  const season = state.season;
  const round = getClubhouseEffectiveRound(state);
  const isCupPending = Boolean(season?.cup?.pendingStage);
  const isUclPhase =
    state.phase === 'ucl' || Boolean(season?.ucl && !season.ucl.completed);
  const timeOfDay: ClubhouseTimeOfDay =
    isCupPending || isUclPhase || (round > 0 && round % 5 === 0)
      ? 'night'
      : 'morning';
  const weatherSeed = hashStr(`${state.userClub.name}:weather:${round}`);
  const weather: ClubhouseWeather = weatherSeed % 100 < 22 ? 'rain' : 'clear';
  return { timeOfDay, weather };
}

function buildInitialDrillBalls(npcs: ClubhouseNpcEntity[]): ClubhouseDrillBall[] {
  const balls: ClubhouseDrillBall[] = [];
  const handledPairs = new Set<string>();
  const npcById = new Map(npcs.map((n) => [n.id, n]));

  for (const npc of npcs) {
    if (
      (npc.routine === 'pitch_pass' || npc.routine === 'academy_drill') &&
      npc.partnerNpcId
    ) {
      const pairKey = [npc.id, npc.partnerNpcId].sort().join('|');
      if (handledPairs.has(pairKey)) continue;
      const partner = npcById.get(npc.partnerNpcId);
      if (!partner) continue;
      handledPairs.add(pairKey);
      balls.push({
        id: `ball_${pairKey}`,
        sceneId: npc.sceneId,
        ownerNpcId: npc.id,
        partnerNpcId: partner.id,
        x: npc.x,
        y: npc.y,
        z: 0,
        startX: npc.x,
        startY: npc.y,
        targetX: partner.x,
        targetY: partner.y,
        progress: (npc.visualSeed % 100) / 100,
        duration: 1.45,
        mode: 'pass',
        spinAngle: 0,
      });
    } else if (
      npc.routine === 'pitch_dribble' ||
      (npc.routine === 'academy_drill' && !npc.partnerNpcId)
    ) {
      balls.push({
        id: `ball_drib_${npc.id}`,
        sceneId: npc.sceneId,
        ownerNpcId: npc.id,
        x: npc.x + 7,
        y: npc.y + 2,
        z: 0,
        startX: npc.x,
        startY: npc.y,
        targetX: npc.x + 7,
        targetY: npc.y + 2,
        progress: 0,
        duration: 1,
        mode: 'dribble',
        spinAngle: 0,
      });
    }
  }
  return balls;
}

export function createClubhouseWorld(state: GameState): ClubhouseWorld {
  const scenes = buildClubhouseSceneBundle();
  const initialMap = scenes.indoor;
  const npcs = buildCampusNpcsFromGameState(state, scenes);
  const spawnPx = tileToPixelCenter(initialMap.spawn.tx, initialMap.spawn.ty);
  const zone = getZoneAtTile(initialMap, initialMap.spawn.tx, initialMap.spawn.ty);
  const atm = determineCampusAtmosphere(state);

  return {
    scenes,
    map: initialMap,
    activeScene: 'indoor',
    manager: {
      sceneId: 'indoor',
      x: spawnPx.x,
      y: spawnPx.y,
      dir: 'down',
      animPhase: 0,
      isMoving: false,
      stepSfxTimer: 0,
      zone,
      isOutdoorOutfit: false,
      path: [],
      pathIndex: 0,
      targetRingTile: null,
      targetRingTimer: 0,
      pendingInteraction: null,
      portalCooldown: 0,
    },
    npcs,
    balls: buildInitialDrillBalls(npcs),
    floatingFx: [],
    timeSec: 0,
    weather: atm.weather,
    timeOfDay: atm.timeOfDay,
  };
}

/**
 * Where a door sign hangs. Outside it is over the door, inside it is on the door itself: never on the
 * walkway in front of it, which is where the manager arrives and stands.
 */
export function getPortalLabelWorldY(portal: Pick<ClubhousePortal, 'centerTy' | 'arrow'>): number {
  return Math.round((portal.centerTy + (portal.arrow === 'down' ? 0.7 : -1.05)) * CLUBHOUSE_TILE_SIZE);
}

/** Transitions the active scene cleanly through a portal (`indoor <-> outdoor`). */
export function applyPortalTransition(
  world: ClubhouseWorld,
  portal: ClubhousePortal,
): ClubhouseSceneId {
  const destMap =
    portal.toScene === 'outdoor' ? world.scenes.outdoor : world.scenes.indoor;
  const destPx = tileToPixelCenter(portal.destTx, portal.destTy);
  const destZone = getZoneAtTile(destMap, portal.destTx, portal.destTy);

  world.activeScene = portal.toScene;
  world.map = destMap;
  world.manager.sceneId = portal.toScene;
  world.manager.x = destPx.x;
  world.manager.y = destPx.y;
  world.manager.dir = portal.destDir;
  world.manager.zone = destZone;
  world.manager.isOutdoorOutfit = portal.toScene === 'outdoor';
  world.manager.path = [];
  world.manager.pathIndex = 0;
  world.manager.pendingInteraction = null;
  world.manager.targetRingTile = { tx: portal.destTx, ty: portal.destTy };
  world.manager.targetRingTimer = 0.7;
  world.manager.portalCooldown = 0.45;
  return portal.toScene;
}

/** 1-click zone warp shortcut across both Indoor & Outdoor scenes (returns whether scene changed). */
export function warpManagerToZone(
  world: ClubhouseWorld,
  zoneId: ClubhouseZoneId,
): { sceneChanged: boolean; newScene: ClubhouseSceneId } {
  const z = world.scenes.zones[zoneId];
  const prevScene = world.activeScene;
  const targetMap =
    z.sceneId === 'outdoor' ? world.scenes.outdoor : world.scenes.indoor;
  const px = tileToPixelCenter(z.warpTx, z.warpTy);

  world.activeScene = z.sceneId;
  world.map = targetMap;
  world.manager.sceneId = z.sceneId;
  world.manager.x = px.x;
  world.manager.y = px.y;
  world.manager.zone = zoneId;
  world.manager.isOutdoorOutfit = z.isOutdoor;
  world.manager.dir = 'down';
  world.manager.path = [];
  world.manager.pathIndex = 0;
  world.manager.pendingInteraction = null;
  world.manager.targetRingTile = { tx: z.warpTx, ty: z.warpTy };
  world.manager.targetRingTimer = 0.85;
  world.manager.portalCooldown = 0.35;

  return { sceneChanged: prevScene !== z.sceneId, newScene: z.sceneId };
}

/** Issues an A* path command to a clicked world pixel coordinate (NPC, trigger, portal, or floor). */
export function commandManagerMoveToPixel(
  world: ClubhouseWorld,
  worldX: number,
  worldY: number,
): { startedPath: boolean; instantInteraction: ClubhousePendingInteraction | null } {
  const map = world.map;
  const startTile = pixelToTile(world.manager.x, world.manager.y);

  // 1) Check if user clicked an NPC in the active scene
  let clickedNpc: ClubhouseNpcEntity | null = null;
  let bestNpcDist = 22;
  for (const npc of world.npcs) {
    if (npc.sceneId !== world.activeScene) continue;
    const dist = Math.hypot(npc.x - worldX, npc.y - 12 - worldY);
    if (dist < bestNpcDist) {
      bestNpcDist = dist;
      clickedNpc = npc;
    }
  }

  if (clickedNpc) {
    const curDist = Math.hypot(
      clickedNpc.x - world.manager.x,
      clickedNpc.y - world.manager.y,
    );
    if (curDist <= 34) {
      world.manager.path = [];
      world.manager.pendingInteraction = null;
      world.manager.dir = directionFromDelta(
        clickedNpc.x - world.manager.x,
        clickedNpc.y - world.manager.y,
      );
      return {
        startedPath: false,
        instantInteraction: { kind: 'npc', npcId: clickedNpc.id },
      };
    }
    const npcTile = pixelToTile(clickedNpc.x, clickedNpc.y);
    const dest = findNearestWalkableTile(map, npcTile, startTile);
    if (dest) {
      const path = findGridPath(map, startTile, dest);
      if (path.length > 0) {
        world.manager.path = path;
        world.manager.pathIndex = 0;
        world.manager.targetRingTile = dest;
        world.manager.targetRingTimer = 1.4;
        world.manager.pendingInteraction = { kind: 'npc', npcId: clickedNpc.id };
        return { startedPath: true, instantInteraction: null };
      }
    }
  }

  // 2) Check if user clicked a room portal doorway
  const clickTile = pixelToTile(worldX, worldY);
  for (const portal of map.portals) {
    if (
      clickTile.tx >= portal.minTx - 1 &&
      clickTile.tx <= portal.maxTx + 1 &&
      clickTile.ty >= portal.minTy - 1 &&
      clickTile.ty <= portal.maxTy + 1
    ) {
      const dest = { tx: Math.round(portal.centerTx), ty: portal.minTy };
      const path = findGridPath(map, startTile, dest);
      if (path.length > 0) {
        world.manager.path = path;
        world.manager.pathIndex = 0;
        world.manager.targetRingTile = dest;
        world.manager.targetRingTimer = 1.4;
        world.manager.pendingInteraction = { kind: 'portal', portalId: portal.id };
        return { startedPath: true, instantInteraction: null };
      }
    }
  }

  // 3) Check if user clicked near a facility trigger in the active scene
  let clickedTrigger: ClubhouseTrigger | null = null;
  for (const trig of map.layers.triggers) {
    const d = Math.abs(clickTile.tx - trig.tx) + Math.abs(clickTile.ty - trig.ty);
    if (d <= 2) {
      clickedTrigger = trig;
      break;
    }
  }

  if (clickedTrigger) {
    const interactPx = tileToPixelCenter(
      clickedTrigger.interactTx,
      clickedTrigger.interactTy,
    );
    const dist = Math.hypot(
      interactPx.x - world.manager.x,
      interactPx.y - world.manager.y,
    );
    if (dist <= 26) {
      world.manager.path = [];
      world.manager.pendingInteraction = null;
      return {
        startedPath: false,
        instantInteraction: { kind: 'trigger', triggerId: clickedTrigger.id },
      };
    }
    const dest = {
      tx: clickedTrigger.interactTx,
      ty: clickedTrigger.interactTy,
    };
    const path = findGridPath(map, startTile, dest);
    if (path.length > 0) {
      world.manager.path = path;
      world.manager.pathIndex = 0;
      world.manager.targetRingTile = dest;
      world.manager.targetRingTimer = 1.4;
      world.manager.pendingInteraction = {
        kind: 'trigger',
        triggerId: clickedTrigger.id,
      };
      return { startedPath: true, instantInteraction: null };
    }
  }

  // 4) Plain floor A* movement
  const dest = findNearestWalkableTile(map, clickTile, startTile);
  if (!dest) return { startedPath: false, instantInteraction: null };
  const path = findGridPath(map, startTile, dest);
  if (path.length === 0) return { startedPath: false, instantInteraction: null };
  world.manager.path = path;
  world.manager.pathIndex = 0;
  world.manager.targetRingTile = dest;
  world.manager.targetRingTimer = 1.2;
  world.manager.pendingInteraction = null;
  return { startedPath: true, instantInteraction: null };
}

export function findNearestInteractable(
  world: ClubhouseWorld,
  maxDistPx = 36,
): ClubhousePendingInteraction | null {
  let best: ClubhousePendingInteraction | null = null;
  let bestDist = maxDistPx;

  for (const npc of world.npcs) {
    if (npc.sceneId !== world.activeScene) continue;
    const d = Math.hypot(npc.x - world.manager.x, npc.y - world.manager.y);
    if (d < bestDist) {
      bestDist = d;
      best = { kind: 'npc', npcId: npc.id };
    }
  }
  for (const trig of world.map.layers.triggers) {
    const px = tileToPixelCenter(trig.interactTx, trig.interactTy);
    const d = Math.hypot(px.x - world.manager.x, px.y - world.manager.y);
    if (d < bestDist) {
      bestDist = d;
      best = { kind: 'trigger', triggerId: trig.id };
    }
  }
  return best;
}

export function spawnEncouragementHearts(
  world: ClubhouseWorld,
  npcId: string,
): void {
  const npc = world.npcs.find((n) => n.id === npcId);
  if (!npc) return;
  npc.heartFxTimer = 2.0;
  for (let i = 0; i < 5; i += 1) {
    world.floatingFx.push({
      id: `heart_${npcId}_${world.timeSec}_${i}`,
      sceneId: npc.sceneId,
      kind: 'heart',
      x: npc.x + (i - 2) * 5,
      y: npc.y - 26 - i * 3,
      life: 1.5 + i * 0.14,
      maxLife: 1.5 + i * 0.14,
    });
  }
}

function directionFromDelta(dx: number, dy: number): ClubhouseDirection {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

function canFootOccupy(map: ClubhouseMapData, x: number, y: number): boolean {
  const r = 4.4;
  const pts: ReadonlyArray<readonly [number, number]> = [
    [x - r, y - 3],
    [x + r, y - 3],
    [x - r, y + 1],
    [x + r, y + 1],
  ];
  for (const [px, py] of pts) {
    const tx = Math.floor(px / map.tileSize);
    const ty = Math.floor(py / map.tileSize);
    if (!isTileWalkable(map, tx, ty)) return false;
  }
  return true;
}

export interface StepClubhouseInput {
  moveX: number;
  moveY: number;
}

export interface StepClubhouseResult {
  arrivedInteraction: ClubhousePendingInteraction | null;
  portalTriggered: ClubhousePortal | null;
  footstepSurface: 'indoor' | 'grass' | 'gravel' | null;
  zoneChanged: ClubhouseZoneId | null;
}

export function stepClubhouseWorld(
  world: ClubhouseWorld,
  input: StepClubhouseInput,
  dtRaw: number,
): StepClubhouseResult {
  const dt = Math.min(0.05, Math.max(0, dtRaw));
  world.timeSec += dt;

  const mgr = world.manager;
  const map = world.map;
  const speed = 82;
  let arrivedInteraction: ClubhousePendingInteraction | null = null;
  let portalTriggered: ClubhousePortal | null = null;
  let footstepSurface: 'indoor' | 'grass' | 'gravel' | null = null;

  if (mgr.portalCooldown > 0) {
    mgr.portalCooldown = Math.max(0, mgr.portalCooldown - dt);
  }

  const hasManualInput =
    Math.abs(input.moveX) > 0.08 || Math.abs(input.moveY) > 0.08;
  let vx = 0;
  let vy = 0;

  if (hasManualInput) {
    mgr.path = [];
    mgr.pathIndex = 0;
    mgr.pendingInteraction = null;
    const len = Math.hypot(input.moveX, input.moveY) || 1;
    vx = (input.moveX / len) * speed;
    vy = (input.moveY / len) * speed;
  } else if (mgr.path.length > 0 && mgr.pathIndex < mgr.path.length) {
    const nextNode = mgr.path[mgr.pathIndex];
    const targetPx = tileToPixelCenter(nextNode.tx, nextNode.ty);
    const dx = targetPx.x - mgr.x;
    const dy = targetPx.y - mgr.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 2.6) {
      mgr.x = targetPx.x;
      mgr.y = targetPx.y;
      mgr.pathIndex += 1;
      if (mgr.pathIndex >= mgr.path.length) {
        mgr.path = [];
        mgr.pathIndex = 0;
        if (mgr.pendingInteraction) {
          if (mgr.pendingInteraction.kind === 'portal') {
            const pId = mgr.pendingInteraction.portalId;
            portalTriggered =
              map.portals.find((p) => p.id === pId) ?? null;
          } else {
            arrivedInteraction = mgr.pendingInteraction;
          }
          mgr.pendingInteraction = null;
        }
      }
    } else {
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    }
  }

  mgr.isMoving = Math.abs(vx) > 0.5 || Math.abs(vy) > 0.5;
  if (mgr.isMoving) {
    mgr.dir = directionFromDelta(vx, vy);
    const nextX = mgr.x + vx * dt;
    if (canFootOccupy(map, nextX, mgr.y)) {
      mgr.x = nextX;
    }
    const nextY = mgr.y + vy * dt;
    if (canFootOccupy(map, mgr.x, nextY)) {
      mgr.y = nextY;
    }
    mgr.animPhase += dt * 7.8;
    mgr.stepSfxTimer -= dt;
    if (mgr.stepSfxTimer <= 0) {
      mgr.stepSfxTimer = 0.27;
      const t = pixelToTile(mgr.x, mgr.y);
      const tileId = map.layers.ground[t.ty]?.[t.tx] ?? 'oak_floor';
      if (tileId.startsWith('grass') || tileId.startsWith('academy')) {
        footstepSurface = 'grass';
      } else if (tileId === 'gravel_path') {
        footstepSurface = 'gravel';
      } else {
        footstepSurface = 'indoor';
      }
    }
  } else {
    mgr.animPhase = 0;
    mgr.stepSfxTimer = 0.05;
  }

  if (mgr.targetRingTimer > 0) {
    mgr.targetRingTimer = Math.max(0, mgr.targetRingTimer - dt);
    if (mgr.targetRingTimer === 0) {
      mgr.targetRingTile = null;
    }
  }

  // Check walk-in room transition portal
  const curTile = pixelToTile(mgr.x, mgr.y);
  if (!portalTriggered && mgr.portalCooldown <= 0) {
    for (const p of map.portals) {
      if (
        curTile.tx >= p.minTx &&
        curTile.tx <= p.maxTx &&
        curTile.ty >= p.minTy &&
        curTile.ty <= p.maxTy
      ) {
        portalTriggered = p;
        break;
      }
    }
  }

  const newZone = getZoneAtTile(map, curTile.tx, curTile.ty);
  const zoneChanged = newZone !== mgr.zone ? newZone : null;
  if (zoneChanged) {
    mgr.zone = newZone;
    mgr.isOutdoorOutfit = world.scenes.zones[newZone].isOutdoor;
  }

  // Update NPCs in active scene
  const npcById = new Map(world.npcs.map((n) => [n.id, n]));
  for (const npc of world.npcs) {
    if (npc.heartFxTimer > 0) {
      npc.heartFxTimer = Math.max(0, npc.heartFxTimer - dt);
    }
    if (npc.sceneId !== world.activeScene) continue;

    if (npc.routine === 'medical_rest' || npc.routine === 'bench_sit') {
      npc.animPhase += dt * 1.4;
      continue;
    }

    if (
      (npc.routine === 'pitch_pass' || npc.routine === 'academy_drill') &&
      npc.partnerNpcId
    ) {
      const partner = npcById.get(npc.partnerNpcId);
      if (partner) {
        npc.dir = directionFromDelta(partner.x - npc.x, partner.y - npc.y);
      }
      npc.animPhase += dt * 3.6;
      continue;
    }

    if (npc.patrolBounds) {
      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 2.4) {
        npc.waitTimer -= dt;
        npc.animPhase = 0;
        if (npc.waitTimer <= 0) {
          const b = npc.patrolBounds;
          const seed = hashStr(`${npc.id}:${Math.floor(world.timeSec * 3)}`);
          const spanX = Math.max(1, b.maxTx - b.minTx + 1);
          const spanY = Math.max(1, b.maxTy - b.minTy + 1);
          const tx = b.minTx + (seed % spanX);
          const ty = b.minTy + ((seed >>> 4) % spanY);
          if (isTileWalkable(map, tx, ty)) {
            const p = tileToPixelCenter(tx, ty);
            npc.targetX = p.x;
            npc.targetY = p.y;
          }
          npc.waitTimer =
            npc.routine === 'locker_wander' ? 2.4 + (seed % 20) * 0.1 : 0.45;
        }
      } else {
        const npcSpeed = npc.routine === 'locker_wander' ? 24 : 40;
        npc.x += (dx / dist) * npcSpeed * dt;
        npc.y += (dy / dist) * npcSpeed * dt;
        npc.dir = directionFromDelta(dx, dy);
        npc.animPhase += dt * (npc.routine === 'locker_wander' ? 4.5 : 7.0);
      }
    }
  }

  // Update active scene drill footballs
  for (const ball of world.balls) {
    if (ball.sceneId !== world.activeScene) continue;
    if (ball.mode === 'pass' && ball.partnerNpcId) {
      ball.progress += dt / ball.duration;
      ball.spinAngle += dt * 11;
      if (ball.progress >= 1) {
        ball.progress = 0;
        const prevOwner = ball.ownerNpcId;
        ball.ownerNpcId = ball.partnerNpcId;
        ball.partnerNpcId = prevOwner;
        const fromNpc = npcById.get(ball.ownerNpcId);
        const toNpc = npcById.get(ball.partnerNpcId);
        if (fromNpc && toNpc) {
          ball.startX = fromNpc.x;
          ball.startY = fromNpc.y - 2;
          ball.targetX = toNpc.x;
          ball.targetY = toNpc.y - 2;
        }
      }
      const t = ball.progress;
      ball.x = ball.startX + (ball.targetX - ball.startX) * t;
      ball.y = ball.startY + (ball.targetY - ball.startY) * t;
      ball.z = Math.sin(t * Math.PI) * 10;
    } else if (ball.mode === 'dribble') {
      const owner = npcById.get(ball.ownerNpcId);
      if (owner) {
        const leadX = owner.dir === 'right' ? 9 : owner.dir === 'left' ? -9 : 0;
        const leadY = owner.dir === 'down' ? 6 : owner.dir === 'up' ? -5 : 1;
        ball.x += (owner.x + leadX - ball.x) * Math.min(1, dt * 10);
        ball.y += (owner.y + leadY - ball.y) * Math.min(1, dt * 10);
        ball.z = Math.abs(Math.sin(owner.animPhase * 1.4)) * 2.5;
        ball.spinAngle += dt * 9;
      }
    }
  }

  for (let i = world.floatingFx.length - 1; i >= 0; i -= 1) {
    const fx = world.floatingFx[i];
    fx.life -= dt;
    fx.y -= dt * 13;
    if (fx.life <= 0) {
      world.floatingFx.splice(i, 1);
    }
  }

  return {
    arrivedInteraction,
    portalTriggered,
    footstepSurface,
    zoneChanged,
  };
}
