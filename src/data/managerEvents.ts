import {
  clampMorale,
  getPlayerCondition,
  getPositionGroup,
  isPlayerActivelyInjured,
  isPlayerRecoveringRust,
  isPlayerUnavailable,
  POSITION_GROUP_LABELS,
} from '../engine/conditionEngine';
import type {
  ActiveManagerEvent,
  ManagerChoiceRiskTier,
  ManagerEventChoiceDef,
  ManagerEventMatchContext,
  ManagerEventOutcomeItem,
  ManagerEventPlayerMatchStat,
  ManagerEventResolution,
  ManagerEventSceneId,
  ManagerEventsState,
  ManagerEventTemplate,
  ManagerEventTriggerType,
  PlayerConditionMap,
} from '../types/condition';
import type { MatchResult } from '../types/league';
import type { Player } from '../types/player';
import { getAllMatchEvents } from '../engine/matchEventList';
import { COMMERCIAL_MANAGER_EVENTS } from './managerEventsCommercial';
import { LOCKER_ROOM_EVENTS } from './managerEventsLocker';
import { PRESS_CONFERENCE_EVENTS } from './managerEventsPress';
import { josa } from '../utils/josa';
import type { JosaPair } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';
import { playerFamilyName } from '../utils/playerShortName';

export const ALL_MANAGER_EVENTS: ManagerEventTemplate[] = [
  ...PRESS_CONFERENCE_EVENTS,
  ...LOCKER_ROOM_EVENTS,
];

export const COMMERCIAL_EVENT_REPLACEMENT_BASE_RATE = 0.23;
export const COMMERCIAL_EVENT_MAX_PER_SEASON = 4;
export const COMMERCIAL_EVENT_MIN_MATCH_GAP = 7;

export interface ManagerEventContextVars {
  teamName: string;
  opponentName: string;
  managerName: string;
  rank: number;
  streak: number;
  playerName?: string;
  positionGroup?: string;
  /** v13.1.0 whatever else a text names ({score}, {apps}), as it was when the text was sent */
  facts?: Readonly<Record<string, string | number>>;
}

const EVENT_PARTICLE_PAIRS: Record<string, JosaPair> = {
  '을(를)': '을/를',
  '를(을)': '을/를',
  '이(가)': '이/가',
  '가(이)': '이/가',
  '은(는)': '은/는',
  '는(은)': '은/는',
  '와(과)': '와/과',
  '과(와)': '와/과',
  '(으)로': '으로/로',
  을: '을/를',
  를: '을/를',
  이: '이/가',
  가: '이/가',
  은: '은/는',
  는: '은/는',
  과: '와/과',
  와: '와/과',
  으로: '으로/로',
  로: '으로/로',
};
// "{playerName}이(가)" and a fixed "{opponentName}를" both follow the name that is filled in
const EVENT_PLACEHOLDER_PARTICLE =
  /\{(\w+)\}(을\(를\)|를\(을\)|이\(가\)|가\(이\)|은\(는\)|는\(은\)|와\(과\)|과\(와\)|\(으\)로|으로(?=[\s,.!?…'"]|$)|[을를이가은는과와로](?=[\s,.!?…'"]|$))/g;

export function interpolateEventText(
  text: string,
  vars: ManagerEventContextVars,
): string {
  const values: Record<string, string> = {
    teamName: vars.teamName,
    opponentName: vars.opponentName,
    managerName: vars.managerName,
    rank: String(vars.rank),
    streak: String(Math.max(2, vars.streak)),
    playerName: vars.playerName ?? '핵심 선수',
    // how a manager calls him across the pitch: the family name alone
    playerCallName: vars.playerName ? playerFamilyName(vars.playerName) : '너',
    positionGroup: vars.positionGroup ?? '선수단',
  };
  for (const [key, value] of Object.entries(vars.facts ?? {})) values[key] = String(value);
  // v12.88 "{managerName} 감독" with the default name "신임 감독" is not doubled
  const titled = text.replace(/\{managerName\} 감독/g, formatManagerTitle(vars.managerName));
  // v12.66: the particle after a filled-in name is picked for that name
  const withParticles = titled.replace(EVENT_PLACEHOLDER_PARTICLE, (match, key: string, particle: string) =>
    key in values ? josa(values[key], EVENT_PARTICLE_PAIRS[particle]) : match,
  );
  return withParticles.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match));
}

export interface ManagerEventSelectionInput {
  eventsState: ManagerEventsState;
  starters: (Player | null)[];
  bench: (Player | null)[];
  conditionMap: PlayerConditionMap;
  teamName: string;
  managerName: string;
  nextOpponentName: string;
  nextOpponentRank?: number;
  userRank: number;
  isCupOrUclNext?: boolean;
  lastMatch?: MatchResult | null;
  lastMatchOpponentName?: string;
  lastMatchWasUserHome?: boolean;
  lastMatchMomPlayerId?: string | null;
  lastMatchRatings?: Record<string, number>;
  recentInjuryJustOccurred?: boolean;
  /** v11.4.0: Strictly opt-in (true ONLY in Solo Career/Dynasty; false in Story Mode & Multiplayer) */
  allowCommercialEvents?: boolean;
  commercialEventsTriggeredCount?: number;
  /** v12.89.0: tier careers earn on their own errands, so fewer offers fall into their lap */
  commercialMaxPerSeason?: number;
  /** v12.89.0: tier careers stay on football business (no bonds, no start-up shares) */
  excludedCommercialIds?: readonly string[];
  matchesSinceLastCommercialEvent?: number;
  dynastyUsedCommercialIds?: string[];
  matchesPlayed?: number;
  /** v12.91 leaves out questions the last match or the next one does not bear out (rng draws stay the same) */
  isAllowed?: (template: ManagerEventTemplate) => boolean;
  /** v12.91 which wording of the chosen event fits (no rng draw) */
  pickVariantId?: (template: ManagerEventTemplate, target: Player | undefined) => string | undefined;
  /** v12.91 the match ahead, named under scenes that take place before it */
  nextMatchLabel?: string;
  rng?: () => number;
}

function getAllSquadPlayers(
  starters: (Player | null)[],
  bench: (Player | null)[],
): Player[] {
  const out: Player[] = [];
  for (const p of starters) if (p) out.push(p);
  for (const p of bench) if (p) out.push(p);
  return out;
}

function getContextBadge(tpl: ManagerEventTemplate): string {
  if (tpl.category === 'commercial') {
    return '구단 경영 · 재정 결정';
  }
  const scopeLabel =
    tpl.targetScope === 'player'
      ? '선수 개인'
      : tpl.targetScope === 'position_group'
        ? POSITION_GROUP_LABELS[tpl.positionGroup ?? 'FW']
        : '팀 전체';
  const catLabel = tpl.category === 'press_conference' ? '기자회견' : '라커룸';
  return `${catLabel} · ${scopeLabel}`;
}

/**
 * Automatically selects the most atmospheric pixel-art scene for an event
 * based on event category, explicit override, target scope, trigger context, speaker label, and competition.
 */
export function resolveManagerEventSceneId(params: {
  template: ManagerEventTemplate;
  isCupOrUclNext?: boolean;
  lastMatch?: MatchResult | null;
}): ManagerEventSceneId {
  const { template, isCupOrUclNext = false, lastMatch = null } = params;
  if (template.sceneIdOverride) {
    return template.sceneIdOverride;
  }
  const sp = template.speakerLabel;
  const tr = template.trigger;
  const id = template.id;

  // Explicit atmospheric scene keywords shared across press & locker events
  if (sp.includes('빗속') || id.includes('rainy')) {
    return 'press_rainy_pitch';
  }
  if (sp.includes('버스') || id.includes('bus')) {
    return 'team_bus_away';
  }
  if (sp.includes('영상 분석실') || id.includes('video_room')) {
    return 'video_analysis_room';
  }
  if (sp.includes('메디컬') || sp.includes('의무실') || id.includes('medical')) {
    return 'medical_rehab_room';
  }
  // the way back from an away match: a plane after a European trip, the bus after any other
  if (id.includes('midseason_team_dinner')) {
    return lastMatch && lastMatch.competition !== 'ucl' ? 'team_bus_away' : 'team_charter_lounge';
  }
  if (sp.includes('이사회') || sp.includes('라운지') || id.includes('boardroom')) {
    return 'club_boardroom';
  }

  if (template.category === 'press_conference') {
    if (
      sp.includes('전술 분석') ||
      sp.includes('스튜디오') ||
      sp.includes('패널') ||
      id.includes('studio')
    ) {
      return 'tv_broadcast_studio';
    }
    if (
      sp.includes('원정') ||
      id.includes('away_curse') ||
      id.includes('hostile_away')
    ) {
      return 'press_hostile_away';
    }
    if (tr === 'unbeaten_run' || id.includes('trophy_corridor')) {
      return 'club_trophy_corridor';
    }
    if (id.includes('home_atmosphere') || sp.includes('팬 데이')) {
      return 'fan_open_training';
    }
    if (
      sp.includes('타블로이드') ||
      sp.includes('가십') ||
      tr === 'heavy_loss' ||
      tr === 'lose_streak' ||
      tr === 'player_poor_rating'
    ) {
      return 'press_night_flash';
    }
    // where the interview takes place comes from who is speaking, before what the next match is
    if (sp.includes('경기 후') || sp.includes('믹스트존')) {
      return 'press_mixed_zone';
    }
    if (
      tr === 'cup_or_ucl' ||
      tr === 'big_match' ||
      tr === 'title_race' ||
      tr === 'player_big_game_ace' ||
      (isCupOrUclNext && sp.includes('사전 기자회견'))
    ) {
      return 'press_ucl_night';
    }
    if (
      sp.includes('방송사') ||
      tr === 'big_win' ||
      tr === 'comeback_win' ||
      tr === 'player_mom_or_hattrick' ||
      tr === 'xg_underperform' ||
      tr === 'conceded_many' ||
      tr === 'win_streak'
    ) {
      return 'press_mixed_zone';
    }
    return 'press_official';
  }

  // Locker room / Club internal scenes
  if (
    tr === 'player_returning_injury' ||
    tr === 'player_injury_cover' ||
    tr === 'fatigue_overload'
  ) {
    return 'medical_rehab_room';
  }

  if (
    tr === 'heavy_loss' ||
    tr === 'lose_streak' ||
    tr === 'player_poor_rating'
  ) {
    return 'locker_defeat_silence';
  }

  if (
    tr === 'player_goal_drought' ||
    id.includes('high_line') ||
    id.includes('rainy_ground')
  ) {
    return 'training_rainy_ground';
  }

  if (
    sp.includes('훈련장') ||
    sp.includes('훈련 후') ||
    id.includes('training')
  ) {
    return 'training_pitch';
  }

  if (tr === 'xg_underperform' || tr === 'conceded_many') {
    return 'video_analysis_room';
  }

  if (template.targetScope === 'position_group') {
    if (tr === 'big_win' || tr === 'clean_sheet_streak') {
      return 'celebration_locker';
    }
    if (tr === 'big_match' || sp.includes('전술 미팅')) {
      return 'locker_prematch_tactics';
    }
    if (tr === 'cup_or_ucl') {
      return 'stadium_tunnel';
    }
    return 'training_pitch';
  }

  if (template.targetScope === 'player') {
    if (tr === 'player_mom_or_hattrick') {
      return 'celebration_locker';
    }
    if (tr === 'player_big_game_ace' || tr === 'cup_or_ucl' || sp.includes('경기 직전')) {
      return 'stadium_tunnel';
    }
    return 'manager_office';
  }

  // Team-wide locker room scenes
  if (tr === 'cup_or_ucl' || id.includes('cup_ucl_knockout') || id.includes('charter')) {
    return 'team_charter_lounge';
  }
  if (tr === 'title_race' || tr === 'unbeaten_run') {
    return 'club_trophy_corridor';
  }
  if (tr === 'win_streak' || id.includes('team_dinner')) {
    return 'fan_open_training';
  }
  if (
    tr === 'big_win' ||
    tr === 'comeback_win' ||
    tr === 'clean_sheet_streak'
  ) {
    return 'celebration_locker';
  }
  if (tr === 'big_match' && sp.includes('경기 직전')) {
    return 'locker_prematch_tactics';
  }
  if (
    tr === 'big_match' ||
    sp.includes('터널') ||
    template.title.includes('터널')
  ) {
    return 'stadium_tunnel';
  }
  return 'locker_home';
}

/**
 * Extracts a concise, high-immersion last-match & individual player stat card snapshot
 * for press conference / locker room popups.
 */
export function buildManagerEventMatchContext(params: {
  lastMatch?: MatchResult | null;
  lastMatchWasUserHome?: boolean;
  teamName: string;
  opponentName?: string;
  targetPlayer?: Player;
  squad: Player[];
}): ManagerEventMatchContext | null {
  const {
    lastMatch,
    lastMatchWasUserHome = true,
    teamName,
    opponentName,
    targetPlayer,
    squad,
  } = params;
  if (!lastMatch) return null;

  const isHome = lastMatchWasUserHome;
  const userGoals = isHome ? lastMatch.homeGoals : lastMatch.awayGoals;
  const oppGoals = isHome ? lastMatch.awayGoals : lastMatch.homeGoals;
  const userTeamId = isHome ? lastMatch.homeTeamId : lastMatch.awayTeamId;

  let outcome: 'W' | 'D' | 'L' =
    userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D';
  let note: string | undefined;
  if (lastMatch.extraTime?.penalties) {
    const penWon = lastMatch.extraTime.penalties.winnerTeamId === userTeamId;
    outcome = penWon ? 'W' : 'L';
    const uPen = isHome
      ? lastMatch.extraTime.penalties.homePenGoals
      : lastMatch.extraTime.penalties.awayPenGoals;
    const oPen = isHome
      ? lastMatch.extraTime.penalties.awayPenGoals
      : lastMatch.extraTime.penalties.homePenGoals;
    note = `PK ${uPen}-${oPen}`;
  } else if (lastMatch.extraTime) {
    note = '연장';
  }

  const competitionLabel =
    lastMatch.competitionLabel ??
    (lastMatch.competition === 'cup'
      ? '자국 컵'
      : lastMatch.competition === 'ucl'
        ? lastMatch.round > 8 ? 'UCL 토너먼트' : `UCL ${lastMatch.round}R`
        : `리그 ${lastMatch.round}R`);

  const allEvents = getAllMatchEvents(lastMatch);

  // Focus player: explicit target player first, otherwise user MOM if user won/starred
  let focusPlayer: Player | undefined = targetPlayer;
  if (!focusPlayer && lastMatch.momPlayerId) {
    focusPlayer = squad.find((p) => p.id === lastMatch.momPlayerId);
  }

  let playerStats: ManagerEventPlayerMatchStat | null = null;
  if (focusPlayer) {
    const pr = lastMatch.playerRatings.find((r) => r.playerId === focusPlayer.id);
    if (pr) {
      let dribbleBeats = 0;
      let savesCount = 0;
      for (const ev of allEvents) {
        if (
          (ev.scorerId === focusPlayer.id || ev.assistId === focusPlayer.id) &&
          ev.dribbleBeatCount &&
          ev.dribbleBeatCount > 0
        ) {
          dribbleBeats += ev.dribbleBeatCount;
        }
        if (
          focusPlayer.position === 'GK' &&
          ev.type === 'save' &&
          ev.teamId !== userTeamId
        ) {
          savesCount += 1;
        }
      }

      const keyMoments: string[] = [];
      const isMom = lastMatch.momPlayerId === focusPlayer.id;
      if (isMom) keyMoments.push('경기 MOM');
      if (pr.goals >= 3) keyMoments.push(`해트트릭 (${pr.goals}골)`);
      else if (pr.goals === 2) keyMoments.push('멀티골');
      if (pr.assists >= 2) keyMoments.push(`멀티 어시스트 (${pr.assists}도움)`);
      if (dribbleBeats >= 2) keyMoments.push(`드리블 돌파 ${dribbleBeats}회`);
      if (focusPlayer.position === 'GK' && oppGoals === 0) {
        keyMoments.push('클린시트');
      }
      if (savesCount >= 2) keyMoments.push(`결정적 선방 ${savesCount}회`);
      if (pr.rating <= 5.9) keyMoments.push('평점 부진');

      playerStats = {
        playerId: focusPlayer.id,
        playerName: focusPlayer.name,
        position: focusPlayer.position,
        subPosition: pr.subPosition,
        ovr: focusPlayer.ovr,
        rating: Math.round(pr.rating * 10) / 10,
        goals: pr.goals,
        assists: pr.assists,
        xg: Math.round(pr.xg * 100) / 100,
        minutesPlayed: pr.minutesPlayed,
        isMom,
        dribbleBeats,
        savesCount,
        keyMoments,
      };
    }
  }

  return {
    competitionLabel,
    userTeamName: teamName,
    opponentName: opponentName || '상대팀',
    userGoals,
    oppGoals,
    outcome,
    note,
    userXg: Math.round((isHome ? lastMatch.homeXg : lastMatch.awayXg) * 100) / 100,
    oppXg: Math.round((isHome ? lastMatch.awayXg : lastMatch.homeXg) * 100) / 100,
    userPossession: Math.round(
      isHome ? lastMatch.homePossession : 100 - lastMatch.homePossession,
    ),
    userShots: isHome ? lastMatch.homeShots : lastMatch.awayShots,
    userShotsOnTarget: isHome
      ? lastMatch.homeShotsOnTarget
      : lastMatch.awayShotsOnTarget,
    momPlayerName: lastMatch.momPlayerName || undefined,
    momRating:
      typeof lastMatch.momRating === 'number'
        ? Math.round(lastMatch.momRating * 10) / 10
        : undefined,
    playerStats,
  };
}

/**
 * Picks a context-aware, non-repeating manager event when cooldown allows.
 * Guarantees no event template repeats within the same season.
 */
/** A text about a young player, or about a role on the pitch, only fits a target of that age or position. */
export function fitsManagerEventTarget(
  template: Pick<ManagerEventTemplate, 'targetMaxAge' | 'targetPositions'>,
  player: Player | undefined,
): boolean {
  if (
    template.targetMaxAge !== undefined &&
    !(typeof player?.age === 'number' && player.age <= template.targetMaxAge)
  ) {
    return false;
  }
  return !template.targetPositions || !player || template.targetPositions.includes(player.position);
}

/** The template in the wording that was chosen for this moment. An unknown id falls back to the default text. */
export function applyManagerEventVariant(
  template: ManagerEventTemplate,
  variantId: string | undefined,
): ManagerEventTemplate {
  const variant = variantId ? template.variants?.find((v) => v.id === variantId) : undefined;
  if (!variant) return template;
  return {
    ...template,
    title: variant.title ?? template.title,
    prompt: variant.prompt ?? template.prompt,
    choices: template.choices.map((c) => {
      const over = variant.choices?.[c.id];
      if (!over) return c;
      return {
        ...c,
        label: over.label ?? c.label,
        quote: over.quote ?? c.quote,
        successEffect: { ...c.successEffect, reactionText: over.reactionText ?? c.successEffect.reactionText },
        ...(c.failEffect
          ? { failEffect: { ...c.failEffect, reactionText: over.failReactionText ?? c.failEffect.reactionText } }
          : {}),
      };
    }) as ManagerEventTemplate['choices'],
  };
}

export function pickNextManagerEvent(
  input: ManagerEventSelectionInput,
): ActiveManagerEvent | null {
  const {
    eventsState,
    starters,
    bench,
    conditionMap,
    teamName,
    managerName,
    nextOpponentName,
    nextOpponentRank = 8,
    userRank,
    isCupOrUclNext = false,
    lastMatch = null,
    lastMatchOpponentName,
    lastMatchWasUserHome = true,
    lastMatchMomPlayerId = null,
    lastMatchRatings = {},
    recentInjuryJustOccurred = false,
    allowCommercialEvents = false,
    commercialEventsTriggeredCount = 0,
    commercialMaxPerSeason = COMMERCIAL_EVENT_MAX_PER_SEASON,
    excludedCommercialIds = [],
    matchesSinceLastCommercialEvent = 99,
    dynastyUsedCommercialIds = [],
    matchesPlayed = 10,
    isAllowed,
    pickVariantId,
    nextMatchLabel,
    rng = Math.random,
  } = input;

  const squad = getAllSquadPlayers(starters, bench);
  if (squad.length === 0) return null;

  // Cooldown gate:
  // - Minimum 2 matches between popups
  // - At 2 matches: 30% if strong dramatic context exists
  // - At 3 matches: 65% chance
  // - At 4+ matches: 100% chance
  const since = eventsState.matchesSinceLastEvent;
  if (since < 2) return null;

  const usedSet = new Set(eventsState.usedEventIds);
  const available = ALL_MANAGER_EVENTS.filter((e) => !usedSet.has(e.id) && (isAllowed?.(e) ?? true));
  if (available.length === 0) return null;

  // Detect active contextual triggers + best matching player for player-scoped triggers
  const triggerCandidates: {
    trigger: ManagerEventTriggerType;
    priority: number;
    player?: Player;
    streakOverride?: number;
  }[] = [];

  // Last match derived signals
  let userGoals = 0;
  let oppGoals = 0;
  let userXg = 0;
  let wasComeback = false;
  if (lastMatch) {
    userGoals = lastMatchWasUserHome ? lastMatch.homeGoals : lastMatch.awayGoals;
    oppGoals = lastMatchWasUserHome ? lastMatch.awayGoals : lastMatch.homeGoals;
    userXg = lastMatchWasUserHome ? lastMatch.homeXg : lastMatch.awayXg;
    const goalEvents = lastMatch.events.filter((e) => e.type === 'goal');
    if (userGoals > oppGoals && goalEvents.length >= 2) {
      const userTeamId = lastMatchWasUserHome
        ? lastMatch.homeTeamId
        : lastMatch.awayTeamId;
      const firstGoalTeamId = goalEvents[0]?.teamId;
      if (firstGoalTeamId && firstGoalTeamId !== userTeamId) {
        wasComeback = true;
      }
    }
  }

  // Individual player triggers
  const activeStarters = starters.filter((p): p is Player => Boolean(p));
  const activeBench = bench.filter((p): p is Player => Boolean(p));

  // 1. Poor rating player (<= 5.9)
  const poorPlayers = squad
    .filter((p) => {
      const r = lastMatchRatings[p.id];
      return typeof r === 'number' && r <= 5.9 && !isPlayerUnavailable(conditionMap[p.id]);
    })
    .sort((a, b) => (lastMatchRatings[a.id] ?? 7) - (lastMatchRatings[b.id] ?? 7));
  if (poorPlayers[0]) {
    triggerCandidates.push({
      trigger: 'player_poor_rating',
      priority: 10,
      player: poorPlayers[0],
    });
  }

  // 2. MOM / Hat-trick star
  if (lastMatchMomPlayerId) {
    const momP = squad.find((p) => p.id === lastMatchMomPlayerId);
    if (momP) {
      triggerCandidates.push({
        trigger: 'player_mom_or_hattrick',
        priority: 9,
        player: momP,
      });
    }
  }

  // 3. Injury cover backup player
  const hasInjuredStarter =
    recentInjuryJustOccurred ||
    squad.some((p) => isPlayerActivelyInjured(conditionMap[p.id]));
  if (hasInjuredStarter && activeBench.length > 0) {
    const healthyBench = activeBench
      .filter((p) => !isPlayerUnavailable(conditionMap[p.id]))
      .sort((a, b) => b.ovr - a.ovr);
    if (healthyBench[0]) {
      triggerCandidates.push({
        trigger: 'player_injury_cover',
        priority: 9,
        player: healthyBench[0],
      });
    }
  }

  // 4. Returning from injury
  const returningPlayer = squad.find((p) => isPlayerRecoveringRust(conditionMap[p.id]));
  if (returningPlayer) {
    triggerCandidates.push({
      trigger: 'player_returning_injury',
      priority: 8,
      player: returningPlayer,
    });
  }

  // 5. Unhappy continuously benched player
  const unhappyBench = activeBench
    .filter((p) => {
      const c = conditionMap[p.id];
      return c && c.consecutiveBenchMatches >= 3 && !isPlayerUnavailable(c);
    })
    .sort((a, b) => b.ovr - a.ovr);
  if (unhappyBench[0]) {
    triggerCandidates.push({
      trigger: 'player_bench_unhappy',
      priority: 8,
      player: unhappyBench[0],
    });
  }

  // 6. Goal drought FW
  const droughtFw = activeStarters
    .filter((p) => {
      const c = conditionMap[p.id];
      return p.position === 'FW' && c && c.recentGoalDrought >= 3;
    })
    .sort((a, b) => (conditionMap[b.id]?.recentGoalDrought ?? 0) - (conditionMap[a.id]?.recentGoalDrought ?? 0));
  if (droughtFw[0]) {
    triggerCandidates.push({
      trigger: 'player_goal_drought',
      priority: 8,
      player: droughtFw[0],
    });
  }

  // Team & position-line triggers
  if (eventsState.recentLossStreak >= 2) {
    triggerCandidates.push({
      trigger: 'lose_streak',
      priority: 9,
      streakOverride: eventsState.recentLossStreak,
    });
  }
  if (lastMatch && userGoals - oppGoals <= -3) {
    triggerCandidates.push({ trigger: 'heavy_loss', priority: 9 });
  }
  if (lastMatch && userGoals - oppGoals >= 3) {
    triggerCandidates.push({ trigger: 'big_win', priority: 8 });
  }
  if (wasComeback) {
    triggerCandidates.push({ trigger: 'comeback_win', priority: 8 });
  }
  if (isCupOrUclNext) {
    triggerCandidates.push({ trigger: 'cup_or_ucl', priority: 8 });
  }
  if (eventsState.recentWinStreak >= 3) {
    triggerCandidates.push({
      trigger: 'win_streak',
      priority: 7,
      streakOverride: eventsState.recentWinStreak,
    });
  }
  if (eventsState.recentCleanSheetStreak >= 2) {
    triggerCandidates.push({
      trigger: 'clean_sheet_streak',
      priority: 7,
      streakOverride: eventsState.recentCleanSheetStreak,
    });
  }
  if (lastMatch && oppGoals >= 3) {
    triggerCandidates.push({ trigger: 'conceded_many', priority: 7 });
  }
  if (lastMatch && userXg >= 1.9 && userGoals <= 1) {
    triggerCandidates.push({ trigger: 'xg_underperform', priority: 8 });
  }
  const ironmanStarters = activeStarters.filter(
    (p) => (conditionMap[p.id]?.consecutiveMatchesPlayed ?? 0) >= 4,
  );
  if (ironmanStarters.length >= 3) {
    triggerCandidates.push({
      trigger: 'fatigue_overload',
      priority: 7,
      player: ironmanStarters[0],
    });
  }
  if (userRank <= 4 && nextOpponentRank <= 4) {
    triggerCandidates.push({ trigger: 'title_race', priority: 8 });
    triggerCandidates.push({ trigger: 'big_match', priority: 7 });
    const ace = [...activeStarters].sort((a, b) => b.ovr - a.ovr)[0];
    if (ace) {
      triggerCandidates.push({
        trigger: 'player_big_game_ace',
        priority: 7,
        player: ace,
      });
    }
  } else if (nextOpponentRank <= 5) {
    triggerCandidates.push({ trigger: 'big_match', priority: 6 });
  }
  if (eventsState.recentUnbeatenStreak >= 5) {
    triggerCandidates.push({
      trigger: 'unbeaten_run',
      priority: 6,
      streakOverride: eventsState.recentUnbeatenStreak,
    });
  }

  // Decide whether to trigger on this match based on cooldown + drama (v5.1: interviews drive morale)
  const hasHighDrama = triggerCandidates.some((c) => c.priority >= 8);
  const triggerChance =
    since >= 3 ? 1.0 : since === 2 ? 0.62 : hasHighDrama ? 0.42 : 0;
  if (rng() > triggerChance) return null;

  // v11.4.0: Ratio-replacement slot for Club Commercial / Sponsor / Investment events (Solo/Dynasty ONLY).
  // NEVER increases overall popup frequency; replaces ~23% of normal event slots (max 4/season, min 7-match gap).
  let chosenTemplate: ManagerEventTemplate | null = null;
  let targetPlayer: Player | undefined;
  let streakVal = Math.max(
    eventsState.recentWinStreak,
    eventsState.recentLossStreak,
    eventsState.recentCleanSheetStreak,
    eventsState.recentUnbeatenStreak,
    2,
  );

  if (
    allowCommercialEvents &&
    matchesPlayed >= 3 &&
    commercialEventsTriggeredCount < commercialMaxPerSeason &&
    matchesSinceLastCommercialEvent >= COMMERCIAL_EVENT_MIN_MATCH_GAP
  ) {
    const dynastyUsedSet = new Set([...usedSet, ...dynastyUsedCommercialIds]);
    const allowedCommercial = COMMERCIAL_MANAGER_EVENTS.filter((e) => !excludedCommercialIds.includes(e.id));
    const freshCommercial = allowedCommercial.filter((e) => !dynastyUsedSet.has(e.id));
    const commercialPool =
      freshCommercial.length > 0
        ? freshCommercial
        : allowedCommercial.filter((e) => !usedSet.has(e.id));

    if (commercialPool.length > 0) {
      const replaceRate =
        matchesPlayed >= 24 && commercialEventsTriggeredCount < 2
          ? 0.3
          : COMMERCIAL_EVENT_REPLACEMENT_BASE_RATE;
      if (rng() < replaceRate) {
        chosenTemplate =
          commercialPool[Math.floor(rng() * commercialPool.length)];
      }
    }
  }

  // Pick matching press/locker template if not replaced by a commercial decision
  if (!chosenTemplate) {
    const sortedTriggers = [...triggerCandidates].sort((a, b) => b.priority - a.priority);
    for (const tc of sortedTriggers) {
      const matching = available.filter(
        (e) => e.trigger === tc.trigger && fitsManagerEventTarget(e, tc.player),
      );
      if (matching.length > 0) {
        chosenTemplate = matching[Math.floor(rng() * matching.length)];
        targetPlayer = tc.player;
        if (tc.streakOverride) streakVal = tc.streakOverride;
        break;
      }
    }
  }

  if (!chosenTemplate) {
    const generalPool = available.filter(
      (e) => e.trigger === 'any' || e.trigger === 'transfer_rumor',
    );
    const ageFree = available.filter((e) => e.targetMaxAge === undefined);
    const pool = generalPool.length > 0 ? generalPool : ageFree.length > 0 ? ageFree : available;
    chosenTemplate = pool[Math.floor(rng() * pool.length)];
  }

  // Ensure a concrete target player for player-scoped templates
  if (chosenTemplate.targetScope === 'player' && !targetPlayer) {
    const healthySquad = squad.filter((p) => !isPlayerUnavailable(conditionMap[p.id]));
    const template = chosenTemplate;
    const fitting = healthySquad.filter((p) => fitsManagerEventTarget(template, p));
    const pickPool = fitting.length > 0 ? fitting : healthySquad.length > 0 ? healthySquad : squad;
    // Prefer top OVR stars or starters
    const weighted = [...pickPool].sort((a, b) => b.ovr - a.ovr).slice(0, 8);
    targetPlayer = weighted[Math.floor(rng() * weighted.length)] ?? pickPool[0];
  }

  return assembleManagerEvent({
    template: chosenTemplate,
    variantId: pickVariantId?.(chosenTemplate, targetPlayer),
    nextMatchLabel,
    targetPlayer,
    streak: streakVal,
    starters,
    bench,
    conditionMap,
    teamName,
    managerName,
    nextOpponentName,
    userRank,
    isCupOrUclNext,
    lastMatch,
    lastMatchOpponentName,
    lastMatchWasUserHome,
  });
}

/** Fills a template for one moment of the season: names, tuned risk, scene and match card. */
export function assembleManagerEvent(input: {
  template: ManagerEventTemplate;
  variantId?: string;
  nextMatchLabel?: string;
  targetPlayer?: Player;
  streak: number;
  starters: (Player | null)[];
  bench: (Player | null)[];
  conditionMap: PlayerConditionMap;
  teamName: string;
  managerName: string;
  nextOpponentName?: string;
  userRank: number;
  isCupOrUclNext?: boolean;
  lastMatch?: MatchResult | null;
  lastMatchOpponentName?: string;
  lastMatchWasUserHome?: boolean;
  facts?: ManagerEventContextVars['facts'];
}): ActiveManagerEvent {
  const chosenTemplate = applyManagerEventVariant(input.template, input.variantId);
  const {
    targetPlayer,
    streak: streakVal,
    starters,
    bench,
    conditionMap,
    teamName,
    managerName,
    nextOpponentName,
    userRank,
    isCupOrUclNext = false,
    lastMatch = null,
    lastMatchOpponentName,
    lastMatchWasUserHome = true,
  } = input;
  const squad = getAllSquadPlayers(starters, bench);

  const vars: ManagerEventContextVars = {
    teamName,
    opponentName: nextOpponentName || '다음 상대팀',
    managerName,
    rank: Math.max(1, userRank),
    streak: streakVal,
    playerName: targetPlayer?.name,
    positionGroup: chosenTemplate.positionGroup
      ? POSITION_GROUP_LABELS[chosenTemplate.positionGroup]
      : undefined,
    ...(input.facts ? { facts: input.facts } : {}),
  };

  const isCommercial = chosenTemplate.category === 'commercial';
  const interpolatedChoices: ManagerEventChoiceDef[] = chosenTemplate.choices.map((c) => {
    const tier = classifyChoiceRiskTier(c);
    const tunedChance = isCommercial
      ? c.successChance
      : tier === 'high'
        ? Math.min(0.58, Math.max(0.48, (c.successChance ?? 0.55) - 0.06))
        : tier === 'medium'
          ? Math.min(0.72, Math.max(0.64, c.successChance ?? 0.68))
          : undefined;
    return {
      ...c,
      riskTier: tier,
      successChance: tunedChance,
      label: interpolateEventText(c.label, vars),
      quote: interpolateEventText(c.quote, vars),
      successEffect: {
        ...c.successEffect,
        reactionText: interpolateEventText(c.successEffect.reactionText, vars),
        ...(c.successEffect.newsHeadlineTemplate
          ? {
              newsHeadlineTemplate: interpolateEventText(
                c.successEffect.newsHeadlineTemplate,
                vars,
              ),
            }
          : {}),
      },
      failEffect: c.failEffect
        ? {
            ...c.failEffect,
            reactionText: interpolateEventText(c.failEffect.reactionText, vars),
            ...(c.failEffect.newsHeadlineTemplate
              ? {
                  newsHeadlineTemplate: interpolateEventText(
                    c.failEffect.newsHeadlineTemplate,
                    vars,
                  ),
                }
              : {}),
          }
        : undefined,
    };
  });

  const sceneId = resolveManagerEventSceneId({
    template: chosenTemplate,
    isCupOrUclNext,
    lastMatch,
  });

  const targetCond = targetPlayer ? conditionMap[targetPlayer.id] : undefined;
  const matchContext = isCommercial
    ? null
    : buildManagerEventMatchContext({
        lastMatch,
        lastMatchWasUserHome,
        teamName,
        opponentName: lastMatchOpponentName,
        targetPlayer,
        squad,
      });

  return {
    templateId: chosenTemplate.id,
    category: chosenTemplate.category,
    sceneId,
    targetScope: chosenTemplate.targetScope,
    positionGroup: chosenTemplate.positionGroup,
    targetPlayerId: targetPlayer?.id,
    targetPlayerName: targetPlayer?.name,
    targetPlayerNationality: targetPlayer?.nationality,
    targetPlayerNationalityCode: targetPlayer?.nationalityCode,
    targetPlayerOvr: targetPlayer?.ovr,
    targetPlayerPosition: targetPlayer?.position,
    targetPlayerMainPosition: targetPlayer?.mainPositions[0],
    targetPlayerAge: targetPlayer?.age,
    targetPlayerMorale: targetCond?.morale ?? 0,
    targetPlayerInjured: Boolean(targetCond && isPlayerActivelyInjured(targetCond)),
    title: interpolateEventText(chosenTemplate.title, vars),
    speakerLabel: interpolateEventText(chosenTemplate.speakerLabel, vars),
    contextBadge: getContextBadge(chosenTemplate),
    prompt: interpolateEventText(chosenTemplate.prompt, vars),
    choices: interpolatedChoices,
    matchContext,
    ...(input.nextMatchLabel && looksAheadToNextMatch(chosenTemplate) ? { nextMatchLabel: input.nextMatchLabel } : {}),
    slumpedPlayers: squad.filter((p) => getPlayerCondition(conditionMap, p.id).morale <= SLUMP_MORALE).length,
  };
}

const PRE_MATCH_TRIGGERS: ReadonlySet<ManagerEventTriggerType> = new Set([
  'big_match',
  'cup_or_ucl',
  'player_big_game_ace',
]);

/** The scene takes place before the next match (tunnel, bus, pre-match press), so that match is the one to name. */
export function looksAheadToNextMatch(template: Pick<ManagerEventTemplate, 'trigger' | 'speakerLabel'>): boolean {
  return PRE_MATCH_TRIGGERS.has(template.trigger) || /사전 기자회견|빅매치|경기 직전/.test(template.speakerLabel);
}

/** Words said on the way out: in the tunnel, on the team bus, in the dressing room with the match about to start. */
export function isRightBeforeKickoff(event: Pick<ActiveManagerEvent, 'speakerLabel'>): boolean {
  return /^(경기 직전|입장 터널|구단 버스)/.test(event.speakerLabel);
}

/** Low enough for the relief bonus of an answer. */
const SLUMP_MORALE = -3;

/** The result the manager's face follows. A scene before a match has none yet. */
export function getSceneMatchOutcome(event: ActiveManagerEvent): ManagerEventMatchContext['outcome'] | undefined {
  return event.nextMatchLabel ? undefined : event.matchContext?.outcome;
}

export function classifyChoiceRiskTier(
  choice: Pick<ManagerEventChoiceDef, 'riskTier' | 'successChance' | 'failEffect' | 'riskLabel'>,
): ManagerChoiceRiskTier {
  if (choice.riskTier) return choice.riskTier;
  if (typeof choice.successChance === 'number' && choice.failEffect) {
    if (choice.successChance <= 0.65 || choice.riskLabel?.includes('하이리스크')) {
      return 'high';
    }
    return 'medium';
  }
  return 'safe';
}

function moraleNote(
  delta: number,
  isRiskSuccess: boolean,
  wasRisky: boolean,
  intended: number,
): string {
  if (delta === 0) return intended > 0 ? '이미 높음' : intended < 0 ? '이미 바닥' : '그대로';
  if (delta >= 3) return '크게 오름';
  if (delta === 2) return wasRisky && isRiskSuccess ? '승부수 적중' : '많이 오름';
  if (delta === 1) return '오름';
  if (delta === -1) return '내려감';
  return '크게 내려감';
}

/** Why the result is smaller than the card promised; nothing to say when it is the same or did not move at all. */
function moraleLimit(delta: number, intended: number, isIndividual: boolean): { limit?: string } {
  if (delta === 0 || Math.abs(delta) >= Math.abs(intended)) return {};
  const reason = intended > 0 ? '이미 높음' : '이미 바닥';
  return { limit: isIndividual ? reason : `일부는 ${reason}` };
}

function scaleChoiceDelta(
  raw: number | undefined,
  tier: ManagerChoiceRiskTier,
  riskSucceeded: boolean,
  isIndividual: boolean,
): number {
  if (!raw || raw === 0) return 0;
  if (tier === 'high') {
    if (riskSucceeded) {
      if (raw > 0) return isIndividual ? Math.max(4, raw + 1) : Math.max(3, raw + 1);
      return raw;
    }
    // High-risk backlash hurts sharply
    if (raw < 0) return isIndividual ? Math.min(-3, raw - 1) : Math.min(-2, raw - 1);
    return raw;
  }
  if (tier === 'medium') {
    if (riskSucceeded && raw > 0) return Math.max(2, raw);
    if (!riskSucceeded && raw < 0) return Math.min(-2, raw);
    return raw;
  }
  // Safe choice: steady, low-return (+1 max positive)
  if (raw > 1) return 1;
  return raw;
}

export interface ManagerChoiceStake {
  label: string;
  /** morale steps (signed); a cash stake uses cashM instead */
  delta?: number;
  cashM?: number;
}

/** What a choice puts at stake, in the same steps the result applies (a capped player may move less). */
export function previewChoiceStakes(
  event: Pick<ActiveManagerEvent, 'category' | 'targetScope' | 'positionGroup' | 'slumpedPlayers'>,
  choice: ManagerEventChoiceDef,
): { win: ManagerChoiceStake[]; lose: ManagerChoiceStake[] } {
  const tier = classifyChoiceRiskTier(choice);
  const risky = tier !== 'safe' && typeof choice.successChance === 'number' && Boolean(choice.failEffect);
  const read = (effect: ManagerEventChoiceDef['successEffect'], won: boolean): ManagerChoiceStake[] => {
    const step = (raw: number | undefined, isIndividual: boolean) =>
      event.category === 'commercial' ? (raw ?? 0) : scaleChoiceDelta(raw, tier, won, isIndividual);
    const targetLabel =
      event.targetScope === 'player'
        ? '선수'
        : event.targetScope === 'position_group' && event.positionGroup
          ? POSITION_GROUP_LABELS[event.positionGroup]
          : null;
    const rows: ManagerChoiceStake[] = [];
    const push = (label: string, delta: number) => {
      if (delta !== 0) rows.push({ label: `${label} 사기`, delta });
    };
    if (targetLabel) push(targetLabel, step(effect.targetMoraleDelta, event.targetScope === 'player'));
    push('팀', step(effect.teamMoraleDelta, false));
    push('선발', step(effect.starterMoraleDelta, false));
    push('벤치', step(effect.benchMoraleDelta, false));
    if (effect.secondaryGroup) push(POSITION_GROUP_LABELS[effect.secondaryGroup], step(effect.secondaryGroupDelta, false));
    // the relief only shows when somebody is there to be relieved
    if (effect.frozenReliefBonus && event.slumpedPlayers) {
      rows.push({ label: `침체 선수 ${event.slumpedPlayers}명 사기`, delta: effect.frozenReliefBonus });
    }
    if (effect.deferredCashDeltaM) rows.push({ label: '시즌 뒤 정산', cashM: effect.deferredCashDeltaM });
    if (effect.ticketRevenueDeltaM) rows.push({ label: '티켓', cashM: effect.ticketRevenueDeltaM });
    return rows;
  };
  return { win: read(choice.successEffect, true), lose: risky && choice.failEffect ? read(choice.failEffect, false) : [] };
}

/**
 * Applies the selected choice of an ActiveManagerEvent to player conditions & team morale,
 * returning updated conditionMap, updated teamMorale, and an intuitive ManagerEventResolution.
 */
export function resolveManagerEventChoice(params: {
  event: ActiveManagerEvent;
  choiceId: string;
  starters: (Player | null)[];
  bench: (Player | null)[];
  conditionMap: PlayerConditionMap;
  currentTeamMorale: number;
  rng?: () => number;
}): {
  nextConditionMap: PlayerConditionMap;
  nextTeamMorale: number;
  resolution: ManagerEventResolution;
} {
  const {
    event,
    choiceId,
    starters,
    bench,
    conditionMap,
    currentTeamMorale,
    rng = Math.random,
  } = params;

  const choice =
    event.choices.find((c) => c.id === choiceId) ?? event.choices[0];
  const riskTier = classifyChoiceRiskTier(choice);
  const wasRisky =
    riskTier !== 'safe' &&
    typeof choice.successChance === 'number' &&
    Boolean(choice.failEffect);
  const riskSucceeded = !wasRisky || rng() < (choice.successChance ?? 1);
  const effect = riskSucceeded
    ? choice.successEffect
    : (choice.failEffect ?? choice.successEffect);

  const nextMap: PlayerConditionMap = { ...conditionMap };
  const starterPlayers = starters.filter((p): p is Player => Boolean(p));
  const benchPlayers = bench.filter((p): p is Player => Boolean(p));
  const allPlayers = [...starterPlayers, ...benchPlayers];

  // Safe choices keep players in steady equilibrium (up to +2);
  // Medium choices push into +3/+4 (OVR +1); High-risk success unlocks +5 🔥 (OVR +2)!
  const tierMaxPositiveCap =
    riskTier === 'high' ? 5 : wasRisky ? 4 : 2;

  const applyDeltaToPlayer = (
    playerId: string,
    delta: number,
    options?: { allowFireIgnition?: boolean; capAt?: number },
  ) => {
    if (delta === 0) return;
    const prev = getPlayerCondition(nextMap, playerId);
    let next = clampMorale(prev.morale + delta);
    if (delta > 0) {
      const allowFire = options?.allowFireIgnition ?? (riskTier === 'high');
      if (!allowFire && prev.morale < 5 && next >= 5) {
        next = 4;
      }
      // v12.91 a player already above the cap stays there: a second +1 of the same answer never adds on top
      const cap = options?.capAt ?? tierMaxPositiveCap;
      if (next > cap) next = Math.max(prev.morale, cap);
    }
    nextMap[playerId] = {
      ...prev,
      morale: next,
    };
  };

  /** Applies one effect to a group and reports what really moved (a capped player moves 0). */
  const applyToGroup = (
    players: readonly { id: string }[],
    delta: number,
    options?: { allowFireIgnition?: boolean; capAt?: number },
  ): number => {
    if (players.length === 0) return 0;
    let moved = 0;
    for (const p of players) {
      const before = getPlayerCondition(nextMap, p.id).morale;
      applyDeltaToPlayer(p.id, delta, options);
      moved += getPlayerCondition(nextMap, p.id).morale - before;
    }
    const mean = moved / players.length;
    if (mean === 0) return 0;
    const rounded = Math.round(mean);
    return rounded === 0 ? Math.sign(mean) : rounded;
  };

  const outcomes: ManagerEventOutcomeItem[] = [];
  let nextTeamMorale = currentTeamMorale;

  const isCommercial = event.category === 'commercial';
  const rawDelta = (raw: number | undefined, isIndividual: boolean) =>
    isCommercial
      ? (raw ?? 0)
      : scaleChoiceDelta(raw, riskTier, riskSucceeded, isIndividual);

  // 1. Primary target effect (player or position_group)
  const scaledTargetDelta = rawDelta(
    effect.targetMoraleDelta,
    event.targetScope === 'player',
  );
  if (scaledTargetDelta !== 0) {
    if (event.targetScope === 'player' && event.targetPlayerId) {
      const applied = applyToGroup([{ id: event.targetPlayerId }], scaledTargetDelta, {
        allowFireIgnition: riskTier === 'high' && riskSucceeded,
        capAt: riskTier === 'safe' ? 3 : tierMaxPositiveCap,
      });
      outcomes.push({
        label: event.targetPlayerName ?? '대상 선수',
        delta: applied,
        note: moraleNote(applied, riskSucceeded, wasRisky, scaledTargetDelta),
        ...moraleLimit(applied, scaledTargetDelta, true),
      });
    } else if (event.targetScope === 'position_group' && event.positionGroup) {
      const applied = applyToGroup(
        allPlayers.filter((p) => getPositionGroup(p.position) === event.positionGroup),
        scaledTargetDelta,
        { allowFireIgnition: riskTier === 'high' && riskSucceeded },
      );
      outcomes.push({
        label: POSITION_GROUP_LABELS[event.positionGroup],
        delta: applied,
        note: moraleNote(applied, riskSucceeded, wasRisky, scaledTargetDelta),
        ...moraleLimit(applied, scaledTargetDelta, false),
      });
    }
  }

  // 2. Whole-team effect
  const scaledTeamDelta = rawDelta(effect.teamMoraleDelta, false);
  if (scaledTeamDelta !== 0) {
    const applied = applyToGroup(allPlayers, scaledTeamDelta, {
      allowFireIgnition: riskTier === 'high' && riskSucceeded,
    });
    const liftedTeamMorale = clampMorale(nextTeamMorale + scaledTeamDelta);
    nextTeamMorale =
      liftedTeamMorale > tierMaxPositiveCap
        ? Math.min(liftedTeamMorale, Math.max(nextTeamMorale, tierMaxPositiveCap))
        : liftedTeamMorale;
    outcomes.push({
      label: '팀',
      delta: applied,
      note: moraleNote(applied, riskSucceeded, wasRisky, scaledTeamDelta),
      ...moraleLimit(applied, scaledTeamDelta, false),
    });
  }

  // 3. Starter-only / Bench-only effects
  const scaledStarterDelta = rawDelta(effect.starterMoraleDelta, false);
  if (scaledStarterDelta !== 0) {
    const applied = applyToGroup(starterPlayers, scaledStarterDelta, {
      allowFireIgnition: riskTier === 'high' && riskSucceeded,
    });
    outcomes.push({
      label: '선발',
      delta: applied,
      note: moraleNote(applied, riskSucceeded, wasRisky, scaledStarterDelta),
      ...moraleLimit(applied, scaledStarterDelta, false),
    });
  }

  const scaledBenchDelta = rawDelta(effect.benchMoraleDelta, false);
  if (scaledBenchDelta !== 0) {
    const applied = applyToGroup(benchPlayers, scaledBenchDelta, {
      allowFireIgnition: riskTier === 'high' && riskSucceeded,
    });
    outcomes.push({
      label: '벤치',
      delta: applied,
      note: moraleNote(applied, riskSucceeded, wasRisky, scaledBenchDelta),
      ...moraleLimit(applied, scaledBenchDelta, false),
    });
  }

  // 4. Secondary position-group bonus
  const scaledSecDelta = rawDelta(effect.secondaryGroupDelta, false);
  if (effect.secondaryGroup && scaledSecDelta !== 0) {
    const applied = applyToGroup(
      allPlayers.filter((p) => getPositionGroup(p.position) === effect.secondaryGroup),
      scaledSecDelta,
      { allowFireIgnition: riskTier === 'high' && riskSucceeded },
    );
    outcomes.push({
      label: POSITION_GROUP_LABELS[effect.secondaryGroup],
      delta: applied,
      note: moraleNote(applied, riskSucceeded, wasRisky, scaledSecDelta),
      ...moraleLimit(applied, scaledSecDelta, false),
    });
  }

  // 5. Frozen morale relief bonus
  if (effect.frozenReliefBonus && effect.frozenReliefBonus > 0) {
    const slumped = allPlayers.filter((p) => getPlayerCondition(conditionMap, p.id).morale <= SLUMP_MORALE);
    if (slumped.length > 0) {
      const applied = applyToGroup(slumped, effect.frozenReliefBonus, { allowFireIgnition: false, capAt: 0 });
      outcomes.push({
        label: `침체 선수 ${slumped.length}명`,
        delta: applied,
        note: applied === 0 ? '이미 풀림' : '침체 회복',
      });
    }
  }

  return {
    nextConditionMap: nextMap,
    nextTeamMorale,
    resolution: {
      eventTitle: event.title,
      category: event.category,
      sceneId: event.sceneId,
      matchOutcome: getSceneMatchOutcome(event),
      chosenLabel: choice.label,
      chosenQuote: choice.quote,
      wasRisky,
      riskSucceeded,
      reactionText: effect.reactionText,
      outcomes,
      ...(typeof effect.deferredCashDeltaM === 'number'
        ? { deferredCashDeltaM: effect.deferredCashDeltaM }
        : {}),
      ...(typeof effect.ticketRevenueDeltaM === 'number'
        ? { ticketRevenueDeltaM: effect.ticketRevenueDeltaM }
        : {}),
      ...(effect.newsHeadlineTemplate
        ? { commercialNewsHeadline: effect.newsHeadlineTemplate }
        : {}),
      ...(effect.newsTone ? { commercialNewsTone: effect.newsTone } : {}),
      target: {
        templateId: event.templateId,
        targetScope: event.targetScope,
        ...(event.nextMatchLabel ? { nextMatchLabel: event.nextMatchLabel } : {}),
        ...(event.rivalBench ? { rivalBench: event.rivalBench } : {}),
        ...(event.positionGroup ? { positionGroup: event.positionGroup } : {}),
        ...(event.targetScope === 'player' && event.targetPlayerName
          ? {
              targetPlayerName: event.targetPlayerName,
              ...(event.targetPlayerId ? { targetPlayerId: event.targetPlayerId } : {}),
              ...(typeof event.targetPlayerAge === 'number' ? { targetPlayerAge: event.targetPlayerAge } : {}),
              ...(event.targetPlayerNationality ? { targetPlayerNationality: event.targetPlayerNationality } : {}),
              ...(event.targetPlayerNationalityCode
                ? { targetPlayerNationalityCode: event.targetPlayerNationalityCode }
                : {}),
              ...(typeof event.targetPlayerOvr === 'number' ? { targetPlayerOvr: event.targetPlayerOvr } : {}),
              ...(event.targetPlayerPosition ? { targetPlayerPosition: event.targetPlayerPosition } : {}),
              ...(event.targetPlayerMainPosition ? { targetPlayerMainPosition: event.targetPlayerMainPosition } : {}),
            }
          : {}),
      },
    },
  };
}
